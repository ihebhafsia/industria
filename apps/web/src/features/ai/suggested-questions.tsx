export function SuggestedQuestions({
  disabled,
  onSelect,
  questions,
}: {
  disabled: boolean
  onSelect(question: string): void
  questions: readonly string[]
}) {
  if (questions.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2">
      {questions.map((question) => (
        <button
          className="border-primary/20 bg-primary/5 text-primary hover:bg-primary/10 rounded-full border px-3 py-1.5 text-left text-xs font-medium disabled:opacity-50"
          disabled={disabled}
          key={question}
          onClick={() => onSelect(question)}
          type="button"
        >
          {question}
        </button>
      ))}
    </div>
  )
}
