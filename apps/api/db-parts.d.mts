export type DatabasePaths = { folder: string; database: string; stamp: string; checksum: string };

export function databasePaths(apps?: string): DatabasePaths;
export function ensureDatabase(paths?: DatabasePaths): string;
export function splitDatabase(paths?: DatabasePaths, options?: { force?: boolean; partSize?: number }): boolean;
