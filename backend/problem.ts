/**
 * An expected failure with a message that is safe to show the merchant.
 * Anything else that is thrown is reported as a generic service error.
 */
export class Problem extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
