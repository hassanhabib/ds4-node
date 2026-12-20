export interface LoggingBroker {
  logInformation(message: string): Promise<void>;
  logWarning(message: string): Promise<void>;
  logError(error: Error): Promise<void>;
  logCritical(error: Error): Promise<void>;
}
