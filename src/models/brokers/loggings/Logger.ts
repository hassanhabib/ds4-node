// Where the package's log lines go. A host passes its own (console works as one); left out,
// nothing is logged.
export interface Logger {
  information(message: string): unknown;
  warning(message: string): unknown;
  error(error: Error): unknown;
  critical(error: Error): unknown;
}
