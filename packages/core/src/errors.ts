export class ContextBridgeError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ContextBridgeError';
    this.code = code;
  }
}
