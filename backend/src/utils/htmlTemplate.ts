import { escapeHtml, safeUrlAttribute, scriptJson } from './escapeHtml';

/** HTML that is already safe. Only `html` and the helpers below create it. */
export class SafeHtml {
  constructor(private readonly markup: string) {}
  toString(): string {
    return this.markup;
  }
}

/**
 * Template tag for HTML. Every value placed in the template is escaped, except HTML made by this same tag.
 * A forgotten case therefore shows up as visible text, never as a security hole.
 */
export const html = (strings: TemplateStringsArray, ...values: unknown[]): SafeHtml =>
  new SafeHtml(
    strings.reduce((markup, part, index) => {
      if (index === 0) return part;
      const value = values[index - 1];
      return markup + (value instanceof SafeHtml ? value.toString() : escapeHtml(value)) + part;
    }, '')
  );

/** Text whose line breaks should be kept. */
export const multilineHtml = (text: unknown): SafeHtml =>
  new SafeHtml(escapeHtml(text).replace(/\r?\n/g, '<br />'));

/** A link for href. Only web addresses are allowed; anything else becomes empty. */
export const linkHtml = (url: unknown): SafeHtml => new SafeHtml(safeUrlAttribute(url));

/** A value for use inside a <script> block. */
export const jsonHtml = (value: unknown): SafeHtml => new SafeHtml(scriptJson(value));
