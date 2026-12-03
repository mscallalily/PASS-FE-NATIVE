import DocumentAssistancePanel, { type AssistanceReport } from "./DocumentAssistancePanel"
import React, { useCallback, useEffect, useRef, useState } from "react"
import { Alert, View } from "react-native"
import { useAuth } from "../context/AuthContext"
import { api } from "../api/client"
import { toUploadFile } from "../api/upload"
import { isAdmin } from "../permissions"
import { useForegroundRefresh } from "../hooks/useForegroundRefresh"
import { Btn, Card, Field, FileUpload, T, type PickedFile } from "./ui"
import PrivateDocumentPreview from "./PrivateDocumentPreview"
import RegistrationVehicleForm from "./RegistrationVehicleForm"
import DateTimeField from "./DateTimeField"
import { Select } from "./Select"
import { C } from "../theme"

type Application = {
  id: number
  reference: string
  revision: number
  status: string
  corrections: Record<string, string>
  reviewed_sections: string[]
  renewal_sections?: string[]
  decision_reason: string | null
  parking_eligible: boolean
  parking_blockers: string[]
  findings: string[]
  document_assistance?: AssistanceReport
  identity: {
    name: string
    first_name: string
    last_name: string
    email: string
    user_code: string
    department: string
    middle_name?: string
    suffix?: string
    contact_number?: string
  }
  license: {
    number: string
    birth_date: string
    expiry_date: string
    status: string
  }
  vehicle: any
  documents: { kind: string; path: string }[]
}
const SECTIONS: Record<string, string> = {
  identity: "Institutional identity",
  license: "Driver’s license",
  vehicle: "Vehicle and OR/CR",
}

function Correction({
  application,
  section,
  saved,
  close,
}: {
  application: Application
  section: string
  saved: () => void
  close: () => void
}) {
  const { token } = useAuth(),
    [file, setFile] = useState<PickedFile | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("")
  const [fields, setFields] = useState<Record<string, string>>(
    section === "license"
      ? {
          license_number: application.license.number ?? "",
          birth_date: application.license.birth_date ?? "",
          expiry_date: application.license.expiry_date ?? "",
        }
      : {
          first_name: application.identity.first_name,
          last_name: application.identity.last_name,
          middle_name: application.identity.middle_name ?? "",
          suffix: application.identity.suffix ?? "",
          user_code: application.identity.user_code,
          department: application.identity.department ?? "",
          contact_number: application.identity.contact_number ?? "",
        },
  )
  const correctionLock = useRef(false),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  if (section === "vehicle")
    return (
      <Card style={{ gap: 12 }}>
        <RegistrationVehicleForm
          initial={application.vehicle}
          retainCr={application.status === "approved" || !!application.renewal_sections?.includes("vehicle")}
          revision={application.revision}
          onSaved={saved}
        />
        <Btn label="Cancel" onPress={close} bg={C.blue50} color={C.royal} />
      </Card>
    )
  const submit = async () => {
    if (!token || !file || busy || correctionLock.current) return
    correctionLock.current = true
    setBusy(true)
    setError("")
    try {
      const form = new FormData()
      form.append("section", section)
      form.append("revision", String(application.revision))
      Object.entries(fields).forEach(([k, v]) => form.append(k, v))
      form.append(
        section === "license" ? "license_file" : "school_id_file",
        toUploadFile(file),
      )
      await api("/registration/application/correct", { token, form })
      if (alive.current) saved()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save correction.")
    } finally {
      correctionLock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return (
    <Card style={{ gap: 12 }}>
      <T s={16} w="bold">
        {SECTIONS[section]} correction / renewal
      </T>
      {Object.entries(fields).map(([key, value]) =>
        key.endsWith("date") ? (
          <DateTimeField
            key={key}
            label={key.replaceAll("_", " ")}
            value={value}
            disabled={busy}
            onChange={(v) => setFields((p) => ({ ...p, [key]: v }))}
          />
        ) : (
          <Field
            key={key}
            label={key.replaceAll("_", " ")}
            value={value}
            editable={!busy}
            onChangeText={(v) => setFields((p) => ({ ...p, [key]: v }))}
          />
        ),
      )}
      <FileUpload
        label="Replacement original document"
        file={file}
        onChange={setFile}
        onError={setError}
        imagesOnly
        disabled={busy}
      />
      {!!error && (
        <T accessibilityRole="alert" s={13} c={C.red700}>
          {error}
        </T>
      )}
      <Btn
        label="Submit this section only"
        onPress={() => void submit()}
        disabled={busy || !file}
      />
      <Btn
        label="Cancel"
        onPress={close}
        disabled={busy}
        bg={C.blue50}
        color={C.royal}
      />
    </Card>
  )
}

export default function RegistrationWorkspace() {
  const { user, token } = useAuth(),
    admin = isAdmin(user?.role ?? null),
    enabled =
      !!token &&
      !!user &&
      (admin || ["student", "faculty", "employee"].includes(user.role ?? ""))
  const [rows, setRows] = useState<Application[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<Application | null>(null),
    [editing, setEditing] = useState(""),
    [page, setPage] = useState(1),
    [lastPage, setLastPage] = useState(1),
    [filter, setFilter] = useState("under_review")
  const [showAccepted, setShowAccepted] = useState(false)
  const [seen, setSeen] = useState<string[]>([]),
    [confirmed, setConfirmed] = useState<string[]>([]),
    [tasks, setTasks] = useState<Record<string, string>>({}),
    [reason, setReason] = useState("")
  const scope = `${user?.id}|${token}`,
    latest = useRef(scope)
  latest.current = scope
  const request = useRef<AbortController | null>(null)
  const [loadedScope, setLoadedScope] = useState(scope)
  const load = useCallback(async () => {
    request.current?.abort()
    if (!enabled || !token) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError("")
    try {
      const result = await api<{
        data: Application[] | Application | null
        last_page?: number
      }>(
        admin
          ? `/registration/applications?status=${filter}&page=${page}`
          : "/registration/application",
        { token, signal: controller.signal },
      )
      if (controller.signal.aborted || latest.current !== scope) return
      setRows(
        Array.isArray(result.data)
          ? result.data
          : result.data
            ? [result.data]
            : [],
      )
      setLastPage(result.last_page ?? 1)
      setLoadedScope(scope)
    } catch (e) {
      if (!controller.signal.aborted && latest.current === scope) {
        setRows([])
        setLoadedScope(scope)
        setError(
          e instanceof Error ? e.message : "Could not load registration.",
        )
      }
    } finally {
      if (!controller.signal.aborted && latest.current === scope)
        setLoading(false)
    }
  }, [enabled, token, admin, filter, page, scope])
  useEffect(() => {
    setRows([])
    setSelected(null)
    setEditing("")
    void load()
    return () => request.current?.abort()
  }, [load])
  useForegroundRefresh(
    async () => {
      if (!loading) await load()
    },
    { enabled: enabled && !selected && !editing && !busy },
  )
  const open = (a: Application) => {
    setSelected(a)
    setShowAccepted(false)
    setSeen([])
    setConfirmed([])
    setTasks({})
    setReason("")
    setError("")
  }
  const [renewalSections, setRenewalSections] = useState<string[]>([])
  const renewalLock = useRef(false)
  const decisionLock = useRef(false)
  const toggleRenewal = (section: string) => setRenewalSections(p => p.includes(section) ? p.filter(s => s !== section) : [...p, section])
  const startRenewal = async () => {
    if (!rows[0] || busy || renewalLock.current || !renewalSections.length) return
    renewalLock.current = true
    setBusy(true)
    setError("")
    const currentScope = scope
    try {
      await api("/registration/application/start-renewal", {token, json: {revision: rows[0].revision, sections: renewalSections}})
      if (latest.current !== currentScope) return
      setRenewalSections([])
      await load()
    } catch (e) {
      if (latest.current === currentScope) setError(e instanceof Error ? e.message : "Could not start renewal.")
    } finally {
      renewalLock.current = false
      if (latest.current === currentScope) setBusy(false)
    }
  }
  const decide = async (decision: string) => {
    if (!selected || !token || busy || decisionLock.current) return
    decisionLock.current = true
    setBusy(true)
    setError("")
    const currentScope = scope
    try {
      await api(`/registration/applications/${selected.id}/review`, {
        token,
        json: {
          revision: selected.revision,
          decision,
          reason,
          confirmed_sections: confirmed,
          ...(decision === "return" ? { corrections: tasks } : {}),
        },
      })
      if (latest.current !== currentScope) return
      setSelected(null)
      await load()
    } catch (e) {
      if (latest.current === currentScope)
        setError(e instanceof Error ? e.message : "Could not save decision.")
    } finally {
      decisionLock.current = false
      if (latest.current === currentScope) setBusy(false)
    }
  }
  if (!enabled || (!admin && !loading && !error && !rows.length)) return null
  if (loadedScope !== scope)
    return (
      <Card>
        <T s={13}>Loading registration…</T>
      </Card>
    )
  const own = rows[0]
  return (
    <Card style={{ gap: 14 }}>
      <T s={19} w="head" c={C.navy}>
        {admin
          ? "Consolidated registration review"
          : "My registration and renewals"}
      </T>
      <T s={12} c={C.slate500}>
        One application · specific corrections · shared web and mobile status
      </T>
      <Btn
        label="Refresh registration"
        onPress={() => void load()}
        disabled={loading || busy || !!editing}
        bg={C.blue50}
        color={C.royal}
      />
      {!!error && (
        <T accessibilityRole="alert" s={13} c={C.red700}>
          {error}
        </T>
      )}
      {loading && !rows.length && <T s={13}>Loading registration…</T>}
      {admin && (
        <>
          <Select
            label="Application queue"
            value={filter}
            options={[
              "under_review",
              "correction_required",
              "approved",
              "rejected",
            ].map((status) => ({
              value: status,
              label: status.replaceAll("_", " "),
            }))}
            onChange={(value) => {
              setPage(1)
              setFilter(value)
            }}
          />
          {!loading && !rows.length && (
            <T s={13}>No applications in this queue.</T>
          )}
          {rows.map((a) => (
            <Card key={a.id} style={{ gap: 8 }}>
              <T s={14} w="bold">
                {a.reference} · {a.identity.name}
              </T>
              <T s={12}>
                {a.vehicle.plate_number} · {a.status.replaceAll("_", " ")}
              </T>
              <Btn
                label="Review complete application"
                onPress={() => open(a)}
                bg={C.blue50}
                color={C.royal}
              />
            </Card>
          ))}
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <Btn
              label="Previous"
              disabled={page === 1 || loading}
              onPress={() => setPage((p) => p - 1)}
              bg={C.blue50}
              color={C.royal}
            />
            <T s={12}>
              {page}/{lastPage}
            </T>
            <Btn
              label="Next"
              disabled={page >= lastPage || loading}
              onPress={() => setPage((p) => p + 1)}
              bg={C.blue50}
              color={C.royal}
            />
          </View>
        </>
      )}
      {!admin && own && (
        <>
          <T s={15} w="bold">
            {own.reference} · {own.status.replaceAll("_", " ")}
          </T>
          <T s={13}>
            {own.vehicle.plate_number} · License valid until{" "}
            {own.license.expiry_date} · Vehicle registration valid until{" "}
            {own.vehicle.registration_valid_until}
          </T>
          <DocumentAssistancePanel key={own.id + "|" + own.revision} report={own.document_assistance} />
          {own.parking_blockers.map((b, i) => (
            <T key={i} s={12} c={C.amber800}>
              {b}
            </T>
          ))}
          {own.parking_eligible && (
            <T s={13} c={C.green700}>
              Documents and authorization are eligible. Your issued RFID and
              selected vehicle are ready for the usual gate checks.
            </T>
          )}
          {!!own.decision_reason && (
            <T s={13}>Reviewer: {own.decision_reason}</T>
          )}
          {Object.entries(own.corrections).map(([section, note]) => (
            <Card key={section} bg={C.amber50} style={{ gap: 8 }}>
              <T s={13}>
                {SECTIONS[section]}: {note}
              </T>
              <Btn
                label="Correct this section"
                onPress={() => setEditing(section)}
              />
            </Card>
          ))}
          {own.status === "approved" && (
            <View style={{gap: 10}}>
              <T s={13}>Select all documents to renew together. Starting renewal pauses entry until approval.</T>
              {[["license", "License"], ["vehicle", "OR/CR"]].map(([section, label]) => <Btn key={section} label={(renewalSections.includes(section) ? "Included" : "Include") + ": " + label} disabled={busy} onPress={() => toggleRenewal(section)} bg={C.blue50} color={C.royal} />)}
              <Btn label="Start renewal package" disabled={busy || !renewalSections.length} onPress={() => void startRenewal()} />
            </View>
          )}
          {!!editing && (
            <Correction
              key={own.revision + "|" + editing}
              application={own}
              section={editing}
              saved={() => {
                setEditing("")
                void load()
              }}
              close={() => setEditing("")}
            />
          )}
        </>
      )}
      {selected && admin && (
        <Card style={{ gap: 12 }}>
          <Btn
            label="Close application"
            onPress={() => setSelected(null)}
            disabled={busy}
            bg={C.blue50}
            color={C.royal}
          />
          <T s={17} w="bold">
            {selected.reference} · {selected.identity.name}
          </T>
          <T s={13}>
            {selected.identity.user_code} · {selected.identity.department}
            {"\n"}
            {selected.license.number} · Birth date {selected.license.birth_date}{" "}
            · License expiry {selected.license.expiry_date}
            {"\n"}
            {selected.vehicle.plate_number} · {selected.vehicle.make}{" "}
            {selected.vehicle.model} · {selected.vehicle.color}
            {"\n"}Registration {selected.vehicle.registration_valid_from} –{" "}
            {selected.vehicle.registration_valid_until}
            {"\n"}Ownership: {selected.vehicle.ownership_relationship} ·{" "}
            {selected.vehicle.ownership_explanation}
          </T>
          {!!selected.reviewed_sections.length && (
            <Btn
              label={
                showAccepted
                  ? "Hide accepted evidence"
                  : "View previously accepted evidence"
              }
              onPress={() => setShowAccepted((v) => !v)}
              bg={C.blue50}
              color={C.royal}
            />
          )}
          <DocumentAssistancePanel key={selected.id + "|" + selected.revision} report={selected.document_assistance} />
          {(!selected.document_assistance ? selected.findings : selected.findings.filter(f => f.startsWith("Confirm authorized"))).map((f, i) => (
            <T key={i} s={12} c={C.amber800}>
              {f}
            </T>
          ))}
          {selected.documents
            .filter(
              (d) =>
                showAccepted ||
                !selected.reviewed_sections.includes(
                  ["or", "cr"].includes(d.kind) ? "vehicle" : d.kind,
                ),
            )
            .map((d) => (
              <PrivateDocumentPreview
                key={selected.id + "|" + selected.revision + "|" + d.kind}
                path={d.path}
                label={d.kind}
                revision={selected.revision}
                onInspected={(ready) =>
                  setSeen((p) =>
                    ready
                      ? p.includes(d.kind)
                        ? p
                        : [...p, d.kind]
                      : p.filter((k) => k !== d.kind),
                  )
                }
              />
            ))}
          {Object.entries(SECTIONS).map(([section, label]) => {
            const accepted = selected.reviewed_sections.includes(section),
              ready = (section === "vehicle" ? ["or", "cr"] : [section]).every(
                (k) => seen.includes(k),
              )
            return (
              <View key={section} style={{ gap: 8 }}>
                <T s={14} w="bold">
                  {label}
                  {accepted ? " · previously accepted" : ""}
                </T>
                <Btn
                  label={
                    confirmed.includes(section)
                      ? "Section inspected ✓"
                      : "Confirm original section inspected"
                  }
                  disabled={accepted || !ready || busy}
                  onPress={() =>
                    setConfirmed((p) =>
                      p.includes(section)
                        ? p.filter((s) => s !== section)
                        : [...p, section],
                    )
                  }
                  bg={C.blue50}
                  color={C.royal}
                />
                <Field
                  label="Correction required (leave blank when accepted)"
                  value={tasks[section] ?? ""}
                  editable={!busy}
                  onChangeText={(value) =>
                    setTasks((p) => {
                      const next = { ...p }
                      if (value.trim()) next[section] = value
                      else delete next[section]
                      return next
                    })
                  }
                />
              </View>
            )
          })}
          <Field
            label="Decision reason"
            value={reason}
            onChangeText={setReason}
            editable={!busy}
          />
          {selected.status === "under_review" && (
            <>
              <Btn
                label="Approve complete application"
                disabled={
                  busy ||
                  !reason.trim() ||
                  Object.keys(tasks).length > 0 ||
                  Object.keys(SECTIONS).some(
                    (s) =>
                      !confirmed.includes(s) &&
                      !selected.reviewed_sections.includes(s),
                  )
                }
                onPress={() => void decide("approve")}
              />
              <Btn
                label="Return selected sections"
                disabled={busy || !reason.trim() || !Object.keys(tasks).length}
                onPress={() => void decide("return")}
                bg={C.blue50}
                color={C.royal}
              />
              <Btn
                label="Reject application"
                disabled={busy || !reason.trim()}
                bg={C.red700}
                onPress={() =>
                  Alert.alert(
                    "Reject application",
                    "The reason will be sent to the owner.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Reject",
                        style: "destructive",
                        onPress: () => void decide("reject"),
                      },
                    ],
                  )
                }
              />
            </>
          )}
        </Card>
      )}
    </Card>
  )
}
