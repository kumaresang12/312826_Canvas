interface TextContent {
  id: string;
  header: string;
  body: string;
}

interface TextContentResponse {
  success: boolean;
  content: TextContent[];
}

interface TextRendererProps {
  data: TextContentResponse;
}

export function renderTextContent({ data }: TextRendererProps) {
  return (
    <div className="space-y-6">
      {data.content.map((item) => (
        <div key={item.id}>
          <h3 className="text-primary font-semibold mb-3">{item.header}</h3>
          <div className="text-tertiary whitespace-pre-wrap leading-relaxed">
            {item.body}
          </div>
        </div>
      ))}
    </div>
  );
}
