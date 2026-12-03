import React, { useEffect, useRef, useState } from "react"
import { View } from "react-native"
import { api } from "../api/client"
import { useAuth } from "../context/AuthContext"
import { Btn, Field, FileUpload, T, type PickedFile } from "./ui"
import { Select } from "./Select"
import DateTimeField from "./DateTimeField"
import { toUploadFile } from "../api/upload"
import { C } from "../theme"

export type RegistrationVehicleFields = {
  plate_number: string
  vehicle_type: string
  make: string
  model: string
  color: string
  year_model: string
  registration_valid_from: string
  registration_valid_until: string
  ownership_relationship: string
  ownership_explanation: string
}
const EMPTY: RegistrationVehicleFields = {
  plate_number: "",
  vehicle_type: "",
  make: "",
  model: "",
  color: "",
  year_model: "",
  registration_valid_from: "",
  registration_valid_until: "",
  ownership_relationship: "owner",
  ownership_explanation: "",
}
export default function RegistrationVehicleForm({
  session,
  initial,
  types,
  revision,
  onSaved,
  onBack,
  onKeepSaved,
  upgradeLicense,
  retainCr = false,
}: {
  session?: { id: string; key: string }
  initial?: Partial<RegistrationVehicleFields>
  types?: string[]
  revision?: number
  onSaved: (data: any) => void
  onBack?: () => void
  onKeepSaved?: () => void
  upgradeLicense?: Record<string, string>
  retainCr?: boolean
}) {
  const { token } = useAuth()
  const [fields, setFields] = useState<RegistrationVehicleFields>({
    ...EMPTY,
    ...initial,
    year_model: String(initial?.year_model ?? ""),
  })
  const [cr, setCr] = useState<PickedFile | null>(null),
    [or, setOr] = useState<PickedFile | null>(null)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [note, setNote] = useState("")
  const generation = useRef(0),
    alive = useRef(true),
    writeLock = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      generation.current++
    }
  }, [])
  const chooseCr = async (file: PickedFile | null) => {
    setCr(file)
    const version = ++generation.current
    if (!file || !session) return
    setBusy(true)
    setError("")
    try {
      const form = new FormData()
      form.append("document_type", "vehicle_cr")
      form.append("document", toUploadFile(file))
      const result = await api<any>(
        `/registration/sessions/${session.id}/vehicle-autofill`,
        {
          form,
          headers: { "X-Registration-Key": session.key },
          timeoutMs: 110000,
        },
      )
      if (version !== generation.current) return
      const read = result.data?.fields ?? result.fields ?? {}
      setFields((previous) => ({
        ...previous,
        ...Object.fromEntries(
          [
            "plate_number",
            "make",
            "model",
            "color",
            "year_model",
            "vehicle_type",
          ]
            .filter((k) => read[k])
            .map((k) => [k, String(read[k])]),
        ),
      }))
      setNote(
        "Check the suggested details. Enter the registration coverage from your current OR/registration evidence.",
      )
    } catch {
      if (version === generation.current)
        setNote(
          "Autofill is unavailable. Enter the details for consolidated document review.",
        )
    } finally {
      if (version === generation.current) setBusy(false)
    }
  }
  const save = async () => {
    if (busy || writeLock.current || (!cr && !retainCr) || !or) return
    writeLock.current = true
    setBusy(true)
    setError("")
    try {
      const form = new FormData()
      Object.entries(fields).forEach(([key, value]) => {
        if (value !== "") form.append(key, value)
      })
      if (cr) form.append("cr_file", toUploadFile(cr))
      form.append("or_file", toUploadFile(or))
      if (upgradeLicense)
        Object.entries(upgradeLicense).forEach(([key, value]) =>
          form.append(key, value),
        )
      if (!session && !upgradeLicense) {
        form.append("section", "vehicle")
        form.append("revision", String(revision))
      }
      const result = await api<any>(
        session
          ? `/registration/sessions/${session.id}/vehicle`
          : upgradeLicense
            ? "/registration/application/complete"
            : "/registration/application/correct",
        {
          form,
          token: session ? undefined : (token ?? undefined),
          headers: session ? { "X-Registration-Key": session.key } : undefined,
          timeoutMs: 110000,
        },
      )
      if (alive.current) onSaved(result.data)
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Vehicle documents could not be saved.",
      )
    } finally {
      writeLock.current = false
      if (alive.current) setBusy(false)
    }
  }
  const ready =
    [
      "plate_number",
      "vehicle_type",
      "make",
      "model",
      "color",
      "registration_valid_from",
      "registration_valid_until",
    ].every((key) => fields[(key as keyof RegistrationVehicleFields)].trim()) &&
    fields.registration_valid_until >= fields.registration_valid_from &&
    (fields.ownership_relationship === "owner" ||
      !!fields.ownership_explanation.trim())
  return (
    <View style={{ gap: 14 }}>
      <T s={19} w="head" c={C.navy}>
        Vehicle and OR/CR
      </T>
      <T s={13}>
        Submit your first vehicle now. Your identity, license and vehicle
        documents receive one consolidated review.
      </T>
      <FileUpload
        label={
          retainCr
            ? "CR replacement (only if changed)"
            : "Certificate of Registration (CR)"
        }
        file={cr}
        onChange={(file) => void chooseCr(file)}
        onError={setError}
        imagesOnly
        disabled={busy}
      />
      <FileUpload
        label="Current Official Receipt (OR)"
        file={or}
        onChange={setOr}
        onError={setError}
        imagesOnly
        disabled={busy}
      />
      {!!note && (
        <T s={12} c={C.slate600}>
          {note}
        </T>
      )}
      {([
        ["plate_number", "Plate number"],
        ["make", "Make"],
        ["model", "Model / series"],
        ["color", "Color"],
        ["year_model", "Year model"],
      ] as const).map(([key, label]) => (
        <Field
          key={key}
          label={label}
          accessibilityLabel={label}
          value={fields[key]}
          editable={!busy}
          onChangeText={(value) => setFields((p) => ({ ...p, [key]: value }))}
          keyboardType={key === "year_model" ? "number-pad" : "default"}
        />
      ))}
      <Select
        label="Vehicle type"
        value={fields.vehicle_type}
        options={(
          types ?? ["Motorcycle", "Sedan", "SUV", "Hatchback", "Pickup", "Van"]
        ).map((type) => ({ value: type, label: type }))}
        onChange={(value) => setFields((p) => ({ ...p, vehicle_type: value }))}
      />
      <DateTimeField
        label="Registration valid from"
        value={fields.registration_valid_from}
        disabled={busy}
        onChange={(value) =>
          setFields((p) => ({ ...p, registration_valid_from: value }))
        }
      />
      <DateTimeField
        label="Registration valid until"
        value={fields.registration_valid_until}
        disabled={busy}
        onChange={(value) =>
          setFields((p) => ({ ...p, registration_valid_until: value }))
        }
      />
      <T s={12} c={C.slate600}>
        Use the current vehicle registration period. Do not enter the CR issue
        date as an expiration date.
      </T>
      <Select
        label="Registered owner relationship"
        value={fields.ownership_relationship}
        options={[
          { value: "owner", label: "Registered owner" },
          { value: "family", label: "Family-owned vehicle" },
          { value: "authorized_user", label: "Authorized user" },
        ]}
        onChange={(value) =>
          setFields((p) => ({ ...p, ownership_relationship: value }))
        }
      />
      {fields.ownership_relationship !== "owner" && (
        <Field
          label="Authorization to use this vehicle"
          value={fields.ownership_explanation}
          editable={!busy}
          onChangeText={(value) =>
            setFields((p) => ({ ...p, ownership_explanation: value }))
          }
        />
      )}
      {!!error && (
        <T accessibilityRole="alert" s={13} c={C.red700}>
          {error}
        </T>
      )}
      <Btn
        label={busy ? "Saving documents…" : "Save vehicle and continue"}
        onPress={() => void save()}
        disabled={busy || !ready || (!cr && !retainCr) || !or}
      />
      {onKeepSaved && (
        <Btn
          label="Continue with saved vehicle"
          onPress={onKeepSaved}
          disabled={busy}
          bg={C.blue50}
          color={C.royal}
        />
      )}
      {onBack && (
        <Btn
          label="Back to license"
          onPress={onBack}
          disabled={busy}
          bg={C.blue50}
          color={C.royal}
        />
      )}
    </View>
  )
}
