/** Ingestion failure with an HTTP status and a message the document owner can act on. */
export class IngestError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
