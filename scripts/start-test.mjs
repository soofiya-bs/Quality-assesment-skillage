// Runs the built app against the separate test database (data/pg-test), port 3100.
import { spawn } from "node:child_process";
process.env.PGLITE_DIR = "data/pg-test";
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3100"], { stdio: "inherit", env: process.env });
child.on("exit", (code) => process.exit(code ?? 0));
