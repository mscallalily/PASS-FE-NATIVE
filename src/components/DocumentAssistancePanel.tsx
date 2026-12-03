import React, { useState } from "react"
import { View } from "react-native"
import { Btn, T } from "./ui"
import { C } from "../theme"

export type AssistanceReport = {
  version: string
  advisory_only: boolean
  attention_count?: number
  documents: {
    kind: string
    label: string
    reading_status: string
    issues: { code: string; message: string; field?: string }[]
    comparisons: { field: string; label: string; read: string | null; submitted: string | null; status: string }[]
  }[]
}
const STATUS: Record<string, string> = { read: "Text extracted", uncertain: "Check the reading", unavailable: "Reader unavailable", not_read: "No recorded reading", matches: "Text agrees", differs: "Compare with original", suggested: "Suggestion", not_checked: "Not checked" }

type Comparison = AssistanceReport["documents"][number]["comparisons"][number]
function currentComparison(c: Comparison, claims?: Record<string, string | number | null | undefined>): Comparison {
  if (!claims || !(c.field in claims)) return c
  const submitted = String(claims[c.field] ?? "").trim()
  const key = (v: string) => v.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "")
  return {...c, submitted: submitted || null, status: !c.read ? "not_read" : !submitted ? "suggested" : key(c.read) === key(submitted) ? "matches" : "differs"}
}

function currentIssues(doc: AssistanceReport["documents"][number], claims?: Record<string, string | number | null | undefined>) {
  const issues = doc.issues.filter(issue => {
    if (issue.code === "field_differs") return false
    const original = doc.comparisons.find(c => c.field === issue.field)
    return !(issue.code === "expired_submitted" && original && claims && original.field in claims && String(claims[original.field] ?? "") !== original.submitted)
  })
  for (const original of doc.comparisons) {
    const c = currentComparison(original, claims)
    if (c.status === "differs") issues.push({code: "field_differs", field: c.field, message: c.label + " differs between the OCR reading and submitted details. Compare both with the original; OCR can be wrong."})
  }
  return issues
}

export default function DocumentAssistancePanel({ report, onUse, claims }: { report?: AssistanceReport; claims?: Record<string, Record<string, string | number | null | undefined>>; onUse?: (field: string, value: string, kind: string) => void }) {
  const [expanded, setExpanded] = useState<string[]>([])
  if (!report?.documents?.length) return null
  return <View accessibilityLabel="Document assistance" style={{ gap: 12, padding: 12, borderWidth: 1, borderColor: C.slate200, borderRadius: 12 }}>
    <T s={15} w="bold">Document assistance</T>
    <T s={12} c={C.slate600}>Compare OCR readings with your details and the original photos. Text agreement does not verify authenticity or grant approval.</T>
    {report.documents.map(doc => {const issues = currentIssues(doc, claims?.[doc.kind]); return <View key={doc.kind} style={{ gap: 8 }}>
      <Btn label={doc.label + " · " + (STATUS[doc.reading_status] ?? "Check original") + (issues.length ? ` · ${issues.length} item(s) to check` : "")} onPress={() => setExpanded(p => p.includes(doc.kind) ? p.filter(k => k !== doc.kind) : [...p, doc.kind])} bg={C.blue50} color={C.royal} />
      {expanded.includes(doc.kind) && <>
        {issues.map((issue, i) => <T key={issue.code + i} s={12} c={C.amber800}>{issue.message}</T>)}
        {doc.comparisons.map(original => {const c = currentComparison(original, claims?.[doc.kind]); return <View key={c.field} style={{ gap: 4, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.slate200 }}>
          <T s={13} w="bold">{c.label} · {STATUS[c.status] ?? "Check original"}</T>
          <T s={12}>OCR reading: {c.read ?? "Not read"}</T><T s={12}>Submitted details: {c.submitted ?? "—"}</T>
          {onUse && c.read && <Btn label={"Use suggestion for " + c.label} onPress={() => onUse(c.field, c.read!, doc.kind)} bg={C.blue50} color={C.royal} />}
        </View>})}
      </>}
    </View>})}
  </View>
}
