import React, { useEffect, useState } from "react"
import { View } from "react-native"
import { api } from "../api/client"
import { useAuth } from "../context/AuthContext"
import { Field, T } from "./ui"
import DateTimeField from "./DateTimeField"
import RegistrationVehicleForm from "./RegistrationVehicleForm"
import { C } from "../theme"

export default function CompleteRegistration() {
  const { token, refreshUser } = useAuth()
  const [fields, setFields] = useState<Record<string, string>>({
      license_number: "",
      birth_date: "",
      expiry_date: "",
    }),
    [ready, setReady] = useState(false),
    [error, setError] = useState("")
  useEffect(() => {
    if (!token) return
    const request = new AbortController()
    api<{ data: Record<string, string> }>("/registration/application/prepare", {
      token,
      signal: request.signal,
    })
      .then((result) => {
        if (!request.signal.aborted) {
          setFields(
            Object.fromEntries(
              Object.entries(result.data).map(([k, v]) => [k, v ?? ""]),
            ),
          )
          setReady(true)
        }
      })
      .catch((e) => {
        if (!request.signal.aborted) setError(e.message)
      })
    return () => request.abort()
  }, [token])
  return (
    <View style={{ gap: 14, alignSelf: "stretch" }}>
      <T s={18} w="bold" c={C.navy}>
        Complete one registration application
      </T>
      <T s={13}>
        Your ID and license photo are already saved. Confirm the license fields
        and add your vehicle and OR/CR. No new account or repeated ID upload is
        needed.
      </T>
      {!!error && (
        <T accessibilityRole="alert" s={13} c={C.red700}>
          {error}
        </T>
      )}
      {ready && (
        <>
          {Object.entries(fields).map(([key, value]) =>
            key.endsWith("date") ? (
              <DateTimeField
                key={key}
                label={key.replace(/_/g, " ")}
                value={value}
                onChange={(v) => setFields((p) => ({ ...p, [key]: v }))}
              />
            ) : (
              <Field
                key={key}
                label={key.replace(/_/g, " ")}
                value={value}
                onChangeText={(v) => setFields((p) => ({ ...p, [key]: v }))}
              />
            ),
          )}
          <RegistrationVehicleForm
            upgradeLicense={fields}
            onSaved={() => void refreshUser().catch((e) => setError(e.message))}
          />
        </>
      )}
    </View>
  )
}
