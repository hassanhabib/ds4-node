import type { Logger } from "../../models/brokers/loggings/Logger.js";
import type { LoggingBroker } from "./LoggingBroker.js";

// Log lines to the host's own logger.
export class NodeLoggingBroker implements LoggingBroker {
  private readonly logger: Logger;

  public constructor(logger: Logger) {
    this.logger = logger;
  }

  public async logInformation(message: string): Promise<void> {
    await this.logger.information(message);
  }

  public async logWarning(message: string): Promise<void> {
    await this.logger.warning(message);
  }

  public async logError(error: Error): Promise<void> {
    await this.logger.error(error);
  }

  public async logCritical(error: Error): Promise<void> {
    await this.logger.critical(error);
  }
}
