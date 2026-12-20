/** Keep Report and Proof exports byte-identical, including the final newline. */
export function jsonFile(data: unknown, name: string) {
  return new File([JSON.stringify(data, null, 2) + '\n'], name, { type: 'application/json' })
}

export function download(file: File) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
