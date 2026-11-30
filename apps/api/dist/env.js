import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
];
const envPath = candidates.find((candidate) => fs.existsSync(candidate));
if (envPath)
    dotenv.config({ path: envPath });
