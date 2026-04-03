from fastapi import APIRouter, HTTPException, Body, UploadFile, File
from fastapi.responses import StreamingResponse
import io
import os
import tempfile
import shutil
import asyncio



router = APIRouter()


@router.post("/convert", response_class=StreamingResponse, tags=["PDF"])
async def convert_html_to_pdf(payload: dict = Body(...)):
    """Convert provided HTML string to PDF using wkhtmltopdf via pdfkit.

    Request body JSON: { "html": "<html>..." }
    Returns: application/pdf stream
    """
    html = payload.get("html")
    if not html:
        raise HTTPException(status_code=400, detail="Missing 'html' in request body")
    try:
        # Import here so dependency is optional at import time
        import pdfkit

        options = {"enable-local-file-access": None}
        pdf_bytes = pdfkit.from_string(html, False, options=options)
        return StreamingResponse(io.BytesIO(pdf_bytes), media_type="application/pdf")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/upload", response_class=StreamingResponse, tags=["PDF"])
async def convert_presentation_to_pdf(file: UploadFile = File(...)):
    """Accept a PPT/PPTX/ODP upload and convert it to PDF using LibreOffice.

    POST multipart/form-data with `file` field. Returns `application/pdf`.
    """
    filename = file.filename or "upload"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in (".ppt", ".pptx", ".odp"):
        raise HTTPException(status_code=400, detail="Unsupported file type")

    tmpdir = tempfile.mkdtemp(prefix="pptconv_")
    in_path = os.path.join(tmpdir, filename)
    try:
        # Save uploaded file
        with open(in_path, "wb") as fh:
            fh.write(await file.read())

        # Run libreoffice headless conversion
        cmd = [
            "soffice",
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            tmpdir,
            in_path,
        ]
        proc = await asyncio.create_subprocess_exec(*cmd, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
        stdout, stderr = await proc.communicate()
        if proc.returncode != 0:
            raise Exception((stderr or stdout).decode(errors="ignore"))

        # Find generated PDF
        out_name = os.path.splitext(filename)[0] + ".pdf"
        out_path = os.path.join(tmpdir, out_name)
        if not os.path.exists(out_path):
            pdfs = [p for p in os.listdir(tmpdir) if p.lower().endswith(".pdf")]
            if not pdfs:
                raise Exception("Conversion failed, no PDF produced")
            out_path = os.path.join(tmpdir, pdfs[0])

        with open(out_path, "rb") as fh:
            data = fh.read()

        return StreamingResponse(io.BytesIO(data), media_type="application/pdf")
    except HTTPException:
        shutil.rmtree(tmpdir, ignore_errors=True)
        raise
    except Exception as e:
        shutil.rmtree(tmpdir, ignore_errors=True)
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
