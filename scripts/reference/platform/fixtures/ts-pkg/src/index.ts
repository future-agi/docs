import type { Remote } from 'remote-lib';
export * from './testing';

/** Options for {@link createClient}. */
export interface ClientOptions {
  /** API key. */
  apiKey?: string;
  retries: number;
}

/**
 * A client.
 *
 * @category Client
 */
export class Client<T extends object = {}> extends Base implements Remote {
  /** Base URL. */
  readonly baseUrl: string = 'x';
  private secret = 1;
  /** Fetch a thing. */
  get(id: string, opts?: ClientOptions): Promise<T>;
  get(id: number): Promise<T>;
  get(id: any): Promise<T> { return null as any; }
  static create(): Client { return new Client(); }
  constructor(readonly options: ClientOptions) { super(); }
}
class Base {}

/**
 * Create a client.
 * @param options - Client options.
 * @returns A new client.
 * @throws Error when keys are missing.
 * @example
 * createClient({ retries: 1 })
 */
export function createClient(options: ClientOptions): Client { return new Client(options); }

export const VERSION = '1.2.3';
export const arrow = async (n: number): Promise<string> => String(n);
export type Mode = 'a' | 'b';
export enum Level { Low = 0, High = 1 }
/** @internal */
export const hidden = 1;
export const textPart = 1;
export type TextPart = { kind: 'text' };
