export interface RunResult {
    stdout: Buffer;
    stderr: string;
    code: number;
}
/** Run a binary and collect its output. Never shells out, so arguments need no quoting. */
export declare function run(bin: string, args: string[], maxBuffer?: number): Promise<RunResult>;
/** Run and throw a useful error if the exit code is non-zero. */
export declare function runOrThrow(bin: string, args: string[], what: string): Promise<RunResult>;
