import { ProgrammingLanguage } from '../types/labRecord';

/**
 * Converts an ISO date string (YYYY-MM-DD) into the exact reference PDF format (DD-MM-YYYY).
 */
export function formatDateForRecord(isoDate: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${day}-${month}-${year}`;
}

/**
 * Generates today's date in local ISO YYYY-MM-DD format suitable for <input type="date">.
 */
export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generates a unique local ID for questions and drafts.
 */
export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Builds a clean PDF filename from the experiment metadata.
 */
export function buildPdfFilename(exNo: string, title: string): string {
  const cleanEx = exNo.trim().replace(/[^a-zA-Z0-9_-]+/g, '') || 'Record';
  const cleanTitle = title
    .trim()
    .replace(/[^a-zA-Z0-9\s_-]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40);
  return cleanTitle ? `Ex_${cleanEx}_${cleanTitle}.pdf` : `Ex_${cleanEx}.pdf`;
}

/**
 * Generates the exact automatic Aim sentence from language & experiment heading.
 * Template: "To write [LANGUAGE] program to implement [HEADING]."
 */
export function generateAimTemplate(
  language: ProgrammingLanguage,
  heading: string,
): string {
  const cleanHeading = heading.trim();
  if (!cleanHeading) return '';
  return `To write ${language} program to implement ${cleanHeading}.`;
}

/**
 * Generates the exact automatic Result sentence from language & experiment heading.
 * Template: "Thus, the [LANGUAGE] programs to implement [HEADING] have been completed successfully."
 */
export function generateResultTemplate(
  language: ProgrammingLanguage,
  heading: string,
): string {
  const cleanHeading = heading.trim();
  if (!cleanHeading) return '';
  return `Thus, the ${language} programs to implement ${cleanHeading} have been completed successfully.`;
}
