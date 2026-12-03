import React, { useEffect, useRef, useState } from "react"
import { api } from "../api/client"
import { useAuth } from "../context/AuthContext"
import { toUploadFile } from "../api/upload"
import { Btn, Card, FileUpload, T, type PickedFile } from "./ui"
import DateTimeField from "./DateTimeField"
import { C } from "../theme"

export default function VehicleRegistrationRenewal({
  id,
  plate,
  onSaved,
  onClose,
}: {
  id: string
  plate: string
  onSaved: () => void
  onClose: () => void
}) {
  const { token } = useAuth()
  const [or, setOr] = useState<PickedFile | null>(null),
    [cr, setCr] = useState<PickedFile | null>(null),
    [from, setFrom] = useState(""),
    [until, setUntil] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("")
  const writeLock = useRef(false),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const submit = async () => {
    if (busy || writeLock.current || !or || !token) return
    writeLock.current = true
    setBusy(true)
    setError("")
    try {
      const form = new FormData()
      form.append("or_document", toUploadFile(or))
      if (cr) form.append("cr_document", toUploadFile(cr))
      form.append("registration_valid_from", from)
      form.append("registration_valid_until", until)
      await api(`/vehicles/${id}/renew-registration`, {
        token,
        form,
        timeoutMs: 120000,
      })
      if (alive.current) onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit renewal.")
    } finally {
      writeLock.current = false
      if (alive.current) setBusy(false)
    }
  }
  return (
    <Card style={{ gap: 12 }}>
      <T s={18} w="bold">
        Renew registration · {plate}
      </T>
      <T s={13}>
        Upload the current OR and registration coverage. Your accepted CR is
        reused unless you replace it. Your account, vehicle identity and
        existing RFID remain the same. Entry waits for vehicle renewal review.
      </T>
      <FileUpload
        label="Current OR"
        file={or}
        onChange={setOr}
        onError={setError}
        imagesOnly
        disabled={busy}
      />
      <FileUpload
        label="CR replacement (only if changed)"
        file={cr}
        onChange={setCr}
        onError={setError}
        imagesOnly
        disabled={busy}
      />
      <DateTimeField
        label="Registration valid from"
        value={from}
        onChange={setFrom}
        disabled={busy}
      />
      <DateTimeField
        label="Registration valid until"
        value={until}
        onChange={setUntil}
        disabled={busy}
      />
      {!!error && (
        <T accessibilityRole="alert" s={13} c={C.red700}>
          {error}
        </T>
      )}
      <Btn
        label="Submit renewal"
        disabled={busy || !or || !from || !until}
        onPress={() => void submit()}
      />
      <Btn
        label="Cancel"
        disabled={busy}
        onPress={onClose}
        bg={C.blue50}
        color={C.royal}
      />
    </Card>
  )
}
