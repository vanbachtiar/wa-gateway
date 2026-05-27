export default function ApiDocs() {
  return (
    <div className="h-[calc(100vh-3.5rem)]">
      <iframe src="/api/v1/docs" className="w-full h-full border-0" title="API Documentation" />
    </div>
  )
}
