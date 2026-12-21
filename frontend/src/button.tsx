import { cva } from 'class-variance-authority'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

const buttonVariants = cva(
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 py-2 font-semibold transition-colors',
  { variants: { variant: { primary: 'bg-[#1454d8] text-white hover:bg-[#0e43b1]', outline: 'border border-[#dce4ef] bg-white hover:bg-[#eaf1ff]' } }, defaultVariants: { variant: 'primary' } },
)

export function buttonClass(variant: 'primary' | 'outline', className?: string) {
  return twMerge(clsx(buttonVariants({ variant }), className))
}
