// Phase 6 Task 9: hands the player a file the worker made. Nothing is sent anywhere; the browser saves it locally.

export function download(fileName: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  // The click has handed the bytes over; the address is no longer needed.
  setTimeout(() => { URL.revokeObjectURL(url); }, 0);
}
