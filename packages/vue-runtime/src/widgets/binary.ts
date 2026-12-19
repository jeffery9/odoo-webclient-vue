function guessMimeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/png';
}

function guessMimeFromBase64(content: string): string {
  if (content.startsWith('iVBOR')) return 'image/png';
  if (content.startsWith('/9j/')) return 'image/jpeg';
  if (content.startsWith('R0lGOD')) return 'image/gif';
  if (content.startsWith('UklGR')) return 'image/webp';
  if (content.startsWith('PHN2Zy') || content.startsWith('PD94bWwg') || content.startsWith('PCFET0NU')) return 'image/svg+xml';
  return 'image/png';
}

export function binaryValueToDataUrl(value: any): string {
  if (!value) return '';
  if (typeof value === 'object') {
    const content = value.content ?? value.value ?? value.data ?? '';
    if (typeof content !== 'string' || !content) return '';
    if (/^(data:|https?:\/\/|\/)/.test(content)) return content;
    const cleaned = content.replace(/\s+/g, '');
    const mime = guessMimeFromBase64(cleaned) || guessMimeFromFilename(String(value.filename || value.name || ''));
    return `data:${mime};base64,${cleaned}`;
  }
  if (typeof value !== 'string') return '';
  if (/^(data:|https?:\/\/|\/)/.test(value)) return value;
  if (value.length > 32 && /^[A-Za-z0-9+/=\r\n]+$/.test(value)) {
    const cleaned = value.replace(/\s+/g, '');
    const mime = guessMimeFromBase64(cleaned);
    return `data:${mime};base64,${cleaned}`;
  }
  return '';
}
