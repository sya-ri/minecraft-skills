#!/usr/bin/env node
import { runLintCli } from "./run.js";

process.exitCode = runLintCli(process.argv.slice(2), { write: console.log, error: console.error });
