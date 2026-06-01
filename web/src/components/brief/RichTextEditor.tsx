import { useEditor, EditorContent } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import {
  LuBold,
  LuItalic,
  LuUnderline,
  LuList,
  LuListOrdered,
  LuLink,
  LuSparkles,
} from 'react-icons/lu';
import { useEffect } from 'react';

// RIAI-4742 / RIAI-4743 — Floating rich-text editor used by Competitor
// Context and Messaging Architecture editing modes. Matches Figma frames
// 08 (Competitor) and 11 (Messaging) — pill-shaped dark bar floating ~8px
// above the current selection: ✨ Rewrite | B | I | U | • | — | 🔗.
//
// The toolbar surfaces via Tiptap's BubbleMenu, which positions itself
// automatically over the selection range and hides when no text is
// selected.
//
// Persistence: the editor stores HTML (`editor.getHTML()`) via onChange
// and writes back into the same `competitiveContext` / `messaging`
// string fields the previous textarea was bound to. Done-state renderers
// in the page consume this via `dangerouslySetInnerHTML` — Tiptap output
// is sanitised by default (it only emits the allow-listed marks from
// StarterKit + the extensions registered here), so we do not run it
// through a separate sanitiser.

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /**
   * Stream D will pass an attach handler (opens UMP Source / device /
   * link picker). For Stream C the 🔗 button is decorative when this
   * prop is undefined.
   */
  onAttachClick?: () => void;
  autoFocus?: boolean;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder,
  onAttachClick,
  autoFocus,
}: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [StarterKit, Underline],
    content: value || '',
    editorProps: {
      attributes: {
        class:
          // RIAI-5697: editor body text was text-ink-900 (near-black) while the
          // saved/done render uses text-ink-700 — so text visibly darkened on
          // entering edit mode and lightened again on save. Match the done-state
          // colour (the Figma-approved resting colour) so it stays consistent.
          // (Copilot review PR #561: dropped `placeholder:text-ink-300` — the
          // Tiptap placeholder is a contenteditable, styled via SCSS
          // `.tiptap-editor p.is-editor-empty…::before`, so that Tailwind class
          // never applied here and was misleading.)
          'tiptap-editor w-full min-h-[8rem] text-sm text-ink-700 bg-transparent outline-none leading-relaxed',
        'data-placeholder': placeholder ?? '',
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    autofocus: autoFocus,
  });

  // Keep external value changes (e.g. parent resets draft) in sync without
  // tearing the cursor when the user is mid-edit.
  useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (value !== current && !editor.isFocused) {
      editor.commands.setContent(value || '', { emitUpdate: false });
    }
  }, [value, editor]);

  if (!editor) {
    return <div className="min-h-[8rem]" />;
  }

  // RIAI-5697: toolbar controls highlight in the brand purple (the same violet
  // accent as the ✨ Rewrite action) — on hover AND when the format is active —
  // matching the Figma toolbar. Previously hover was a faint white wash and the
  // active state barely read.
  // RIAI-5697: two states, per Figma — controls always show as white icons
  // (so the strip is always legible), and turn brand-purple on hover. Active
  // formats stay purple so the applied state reads.
  const btn =
    'inline-flex items-center justify-center h-7 w-7 rounded-full text-white hover:bg-violet-500 hover:text-white transition';
  const btnActive = 'bg-violet-500 text-white';
  const divider = <span className="h-4 w-px bg-white/20" />;

  return (
    <div>
      <BubbleMenu
        editor={editor}
        options={{ placement: 'top', offset: 8 }}
        className="flex items-center gap-1 px-2 py-1.5 rounded-full bg-ink-900 shadow-lg"
      >
        <button
          type="button"
          // Rewrite follows the same two-state rule as the rest: white by
          // default, purple on hover (the wider pill just fits the label).
          className={`${btn} gap-1 px-2 w-auto text-[11px] font-medium`}
          // TODO(RIAI-3656) — wire to LLM rewrite endpoint.
          onClick={() => {
            /* decorative */
          }}
          title="Rewrite with AI"
        >
          <LuSparkles size={12} />
          <span>Rewrite</span>
        </button>
        {divider}
        <button
          type="button"
          className={`${btn} ${editor.isActive('bold') ? btnActive : ''}`}
          onClick={() => editor.chain().focus().toggleBold().run()}
          title="Bold"
        >
          <LuBold size={13} />
        </button>
        <button
          type="button"
          className={`${btn} ${editor.isActive('italic') ? btnActive : ''}`}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          title="Italic"
        >
          <LuItalic size={13} />
        </button>
        <button
          type="button"
          className={`${btn} ${editor.isActive('underline') ? btnActive : ''}`}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          title="Underline"
        >
          <LuUnderline size={13} />
        </button>
        {divider}
        <button
          type="button"
          className={`${btn} ${editor.isActive('bulletList') ? btnActive : ''}`}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          title="Bullet list"
        >
          <LuList size={13} />
        </button>
        <button
          type="button"
          className={`${btn} ${editor.isActive('orderedList') ? btnActive : ''}`}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          title="Numbered list"
        >
          <LuListOrdered size={13} />
        </button>
        {divider}
        <button
          type="button"
          className={btn}
          onClick={() => {
            if (onAttachClick) onAttachClick();
            // else: decorative — Stream D will wire the picker.
          }}
          title="Attach reference"
        >
          <LuLink size={13} />
        </button>
      </BubbleMenu>
      <EditorContent editor={editor} />
    </div>
  );
}
