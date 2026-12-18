"use client"

import { ArrowUp, Square } from "lucide-react"
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"

import { Button } from "@/components/ui/button"

const MAX = 4000

export interface ComposerHandle {
  focus: () => void
  setValue: (v: string) => void
}

interface Props {
  busy: boolean
  onSend: (text: string) => void
  onStop: () => void
}

export const Composer = forwardRef<ComposerHandle, Props>(function Composer({ busy, onSend, onStop }, ref) {
  const [value, setValue] = useState("")
  const ta = useRef<HTMLTextAreaElement>(null)

  useImperativeHandle(ref, () => ({
    focus: () => ta.current?.focus(),
    setValue: (v: string) => {
      setValue(v)
      ta.current?.focus()
    },
  }))

  // Tự giãn chiều cao theo nội dung
  useEffect(() => {
    const el = ta.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [value])

  function submit() {
    const text = value.trim()
    if (!text || busy) return
    onSend(text)
    setValue("")
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
      className="rounded-2xl border bg-card p-2 shadow-sm transition-colors duration-200 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20"
    >
      <label htmlFor="question" className="sr-only">
        Nhập câu hỏi
      </label>
      <textarea
        id="question"
        ref={ta}
        rows={1}
        value={value}
        maxLength={MAX}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder="Đặt câu hỏi về quy định, quy trình, biểu mẫu…"
        className="block max-h-[200px] w-full resize-none bg-transparent px-2 py-2 text-base leading-relaxed outline-none placeholder:text-muted-foreground sm:text-[15px]"
      />
      <div className="flex items-center justify-between gap-2 pl-2">
        <p className="text-xs text-muted-foreground">
          <span className="hidden sm:inline">Enter để gửi, Shift + Enter để xuống dòng</span>
          {value.length > MAX - 500 && (
            <span className="ml-2" aria-live="polite">
              {value.length}/{MAX}
            </span>
          )}
        </p>
        {busy ? (
          <Button type="button" variant="outline" className="size-10 rounded-xl" onClick={onStop} aria-label="Dừng trả lời">
            <Square className="size-3.5 fill-current" aria-hidden="true" />
          </Button>
        ) : (
          <Button type="submit" className="size-10 rounded-xl" disabled={!value.trim()} aria-label="Gửi câu hỏi">
            <ArrowUp className="size-5" aria-hidden="true" />
          </Button>
        )}
      </div>
    </form>
  )
})
