// The resume lives outside static/ so it is never served, and data/ is git-ignored.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export const RESUME_PATH = resolve('data/resume.pdf');
export const MAX_RESUME_BYTES = 5_000_000;

/** Why this upload is not a usable resume, or null when it is fine. */
export function resumeProblem(bytes: Uint8Array): string | null {
	if (bytes.byteLength === 0) return 'Choose a PDF file.';
	if (bytes.byteLength > MAX_RESUME_BYTES) return 'The PDF is over 5 MB.';
	// Check the bytes, not the file name: "%PDF-" starts every PDF.
	if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') return 'That file is not a PDF.';
	return null;
}

export function safeFileName(name: string): string {
	const base = name.split(/[\\/]/).pop() ?? 'resume.pdf';
	const clean = base
		.replace(/[^\w .()-]/g, '')
		.trim()
		.slice(0, 80);
	return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean || 'resume'}.pdf`;
}

export async function saveResume(bytes: Uint8Array): Promise<void> {
	await mkdir(dirname(RESUME_PATH), { recursive: true });
	await writeFile(RESUME_PATH, bytes);
}

export async function removeResume(): Promise<void> {
	await rm(RESUME_PATH, { force: true });
}
