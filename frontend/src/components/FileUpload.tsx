import { useCallback } from 'react'
import { useDropzone, type Accept } from 'react-dropzone'
import { UploadCloud, FileText, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function FileUpload({
  onFileSelected,
  accept,
  title = 'Drop your file here',
  subtitle = 'Supports PDF, CSV, or Excel (.xlsx)',
  loading = false,
  loadingLabel = 'Reading document...',
  compact = false,
  className,
}: {
  onFileSelected: (file: File) => void
  accept?: Accept
  title?: string
  subtitle?: string
  loading?: boolean
  loadingLabel?: string
  compact?: boolean
  className?: string
}) {
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        onFileSelected(acceptedFiles[0])
      }
    },
    [onFileSelected]
  )

  const { getRootProps, getInputProps, isDragActive, acceptedFiles } = useDropzone({
    onDrop,
    multiple: false,
    disabled: loading,
    accept: accept ?? {
      'application/pdf': ['.pdf'],
      'text/csv': ['.csv'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
    },
  })

  return (
    <div
      {...getRootProps()}
      className={cn(
        'group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all duration-150',
        isDragActive
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]/50 hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50',
        compact ? 'p-5' : 'p-8',
        loading && 'pointer-events-none opacity-75',
        className
      )}
    >
      <input {...getInputProps()} />
      {loading ? (
        <div className="flex flex-col items-center text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
          <p className="mt-3 font-heading text-sm font-semibold text-[var(--text-primary)]">
            {loadingLabel}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Extracting clauses and matching source quotes...
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm transition-transform group-hover:scale-105">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="mt-3 font-heading text-sm font-semibold text-[var(--text-primary)]">
            {isDragActive ? 'Drop file to upload' : title}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{subtitle}</p>
          {acceptedFiles.length > 0 && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs text-[var(--accent)]">
              <FileText className="h-3.5 w-3.5" />
              <span>{acceptedFiles[0].name}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
