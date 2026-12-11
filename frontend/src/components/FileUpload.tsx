import { useCallback } from 'react'
import { useDropzone, type Accept } from 'react-dropzone'
import { UploadCloud, FileText, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export function FileUpload({
  onFileSelected,
  accept,
  title = 'Drag & drop your file here',
  subtitle = 'Supports PDF, CSV, or Excel (.xlsx)',
  loading = false,
  loadingLabel = 'Processing file...',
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
        'group flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed transition-all',
        isDragActive
          ? 'border-[#F7B04A] bg-[#F7B04A]/10'
          : 'border-[#26305A] bg-[#0B1026]/60 hover:border-[#F7B04A]/60 hover:bg-[#172149]/50',
        compact ? 'p-5' : 'p-8',
        loading && 'pointer-events-none opacity-75',
        className
      )}
    >
      <input {...getInputProps()} />
      {loading ? (
        <div className="flex flex-col items-center text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#F7B04A]" />
          <p className="mt-3 font-heading text-sm font-semibold text-[#E8ECFF]">
            {loadingLabel}
          </p>
          <p className="mt-1 text-xs text-[#9AA6D1]">
            Extracting clauses and matching source quotes...
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#26305A] bg-[#121A3A] text-[#F7B04A] transition-transform group-hover:scale-105">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="mt-3 font-heading text-sm font-semibold text-[#E8ECFF]">
            {isDragActive ? 'Drop file to upload' : title}
          </p>
          <p className="mt-1 text-xs text-[#9AA6D1]">{subtitle}</p>
          {acceptedFiles.length > 0 && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#26305A] bg-[#121A3A] px-3 py-1 text-xs text-[#22D3EE]">
              <FileText className="h-3.5 w-3.5" />
              <span>{acceptedFiles[0].name}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
