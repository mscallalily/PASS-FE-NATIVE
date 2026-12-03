import React from "react"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native"
import RegistrationVehicleForm from "../src/components/RegistrationVehicleForm"
import { api } from "../src/api/client"

jest.mock("../src/context/AuthContext", () => ({
  useAuth: () => ({ token: null, user: null }),
}))
jest.mock("../src/api/client", () => ({ api: jest.fn() }))
jest.mock("../src/api/upload", () => ({
  toUploadFile: () =>
    new (require("buffer").Blob)(["synthetic"], { type: "image/jpeg" }),
}))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock("../src/components/ui", () => {
  const actual = jest.requireActual("../src/components/ui"),
    React = require("react"),
    { Pressable, Text } = require("react-native")
  return {
    ...actual,
    FileUpload: ({ label, onChange, disabled }: any) =>
      React.createElement(
        Pressable,
        {
          disabled,
          onPress: () =>
            onChange({
              uri: "file:///synthetic.jpg",
              name: label + ".jpg",
              type: "image/jpeg",
              size: 100,
            }),
        },
        React.createElement(Text, null, label),
      ),
  }
})
const fields = {
  plate_number: "ABC 1234",
  vehicle_type: "Sedan",
  make: "TOYOTA",
  model: "VIOS",
  color: "WHITE",
  year_model: "2022",
  registration_valid_from: "2026-01-01",
  registration_valid_until: "2030-12-31",
  ownership_relationship: "owner",
  ownership_explanation: "",
}
beforeEach(() => {
  jest.clearAllMocks()
  ;(api as jest.Mock).mockImplementation(async (path: string) =>
    path.endsWith("/vehicle-autofill")
      ? { data: { fields: { make: "TOYOTA" } } }
      : { data: { vehicle: fields } },
  )
})

test("registration sends both original OR/CR and confirmed validity under its owner key without approving anything", async () => {
  const saved = jest.fn()
  await render(
    <RegistrationVehicleForm
      session={{ id: "draft", key: "owner-key" }}
      initial={fields}
      onSaved={saved}
    />,
  )
  expect(screen.getByText("Save vehicle and continue")).toBeDisabled()
  await fireEvent.press(screen.getByText("Certificate of Registration (CR)"))
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/registration/sessions/draft/vehicle-autofill",
      expect.anything(),
    ),
  )
  await fireEvent.press(screen.getByText("Current Official Receipt (OR)"))
  await fireEvent.press(screen.getByText("Save vehicle and continue"))
  await waitFor(() => expect(saved).toHaveBeenCalledWith({ vehicle: fields }))
  const options = (api as jest.Mock).mock.calls.find(([p]) =>
    p.endsWith("/vehicle"),
  )[1]
  expect(options.headers["X-Registration-Key"]).toBe("owner-key")
  expect(options.form.get("cr_file")).toBeTruthy()
  expect(options.form.get("or_file")).toBeTruthy()
  expect(options.form.get("registration_valid_until")).toBe("2030-12-31")
  expect(options.form.get("authorization_status")).toBeNull()
  expect(options.token).toBeUndefined()
})

test("an obsolete upload cannot advance a replacement registration after its form unmounts", async () => {
  let finish: (value: unknown) => void
  const pending = new Promise((resolve) => {
    finish = resolve
  })
  ;(api as jest.Mock).mockImplementation((path: string) =>
    path.endsWith("/vehicle")
      ? pending
      : Promise.resolve({ data: { fields: {} } }),
  )
  const saved = jest.fn()
  const view = await render(
    <RegistrationVehicleForm
      session={{ id: "old", key: "old-key" }}
      initial={fields}
      onSaved={saved}
    />,
  )
  await fireEvent.press(screen.getByText("Certificate of Registration (CR)"))
  await fireEvent.press(screen.getByText("Current Official Receipt (OR)"))
  await fireEvent.press(screen.getByText("Save vehicle and continue"))
  await view.unmount()
  await act(async () => {
    finish({ data: { vehicle: fields } })
  })
  expect(saved).not.toHaveBeenCalled()
})

test("a replacement CR reading preserves entered details and OR reading is explicitly requested", async () => {
  ;(api as jest.Mock).mockResolvedValue({fields: {make: "HONDA"}, message: "Check this OCR reading against the original.", issues: ["Some printed text could not be read."]})
  await render(<RegistrationVehicleForm session={{id: "draft", key: "owner-key"}} initial={fields} onSaved={jest.fn()} />)
  await fireEvent.press(screen.getByText("Certificate of Registration (CR)"))
  await screen.findByText(/Check this OCR reading against the original/)
  expect(screen.getByDisplayValue("TOYOTA")).toBeTruthy()
  expect(screen.queryByDisplayValue("HONDA")).toBeNull()
  await fireEvent.press(screen.getByText("Current Official Receipt (OR)"))
  expect((api as jest.Mock).mock.calls).toHaveLength(1)
  await fireEvent.press(screen.getByText("Read OR suggestions"))
  await waitFor(() => expect((api as jest.Mock).mock.calls).toHaveLength(2))
  expect((api as jest.Mock).mock.calls[1][1].form.get("document_type")).toBe("vehicle_or")
  expect(screen.getByDisplayValue("TOYOTA")).toBeTruthy()
})
