// Types for the vendored qrcode-generator 2.0.4 (MIT, Kazuhiko Arase): only what the poster maker uses.
interface QR { addData(data: string): void; make(): void; getModuleCount(): number; isDark(row: number, col: number): boolean }
declare function qrcode(typeNumber: number, errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H'): QR
export default qrcode
