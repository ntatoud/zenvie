export const downloadFile = (
  fileName: string,
  text: string,
  type: string
): void => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.click();
  // The click has handed the file to the browser: the URL is no longer needed.
  URL.revokeObjectURL(url);
};
