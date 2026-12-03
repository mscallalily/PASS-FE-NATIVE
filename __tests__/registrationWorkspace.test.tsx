import React from "react"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native"
import RegistrationWorkspace from "../src/components/RegistrationWorkspace"
import { api } from "../src/api/client"
let mockRole = "student",
  mockId = "1"
const mockDecision = { press: null as null | (() => void) }
jest.mock("../src/context/AuthContext", () => ({
  useAuth: () => ({
    user: { id: mockId, role: mockRole },
    token: "token-" + mockId,
  }),
}))
jest.mock("../src/api/client", () => ({ api: jest.fn() }))
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock("../src/components/ui", () => {
  const actual = jest.requireActual("../src/components/ui"),
    React = require("react")
  return {
    ...actual,
    Btn: (props: any) => {
      if (props.label === "Approve complete application")
        mockDecision.press = props.onPress
      return React.createElement(actual.Btn, props)
    },
  }
})
jest.mock("../src/components/PrivateDocumentPreview", () => {
  const React = require("react"),
    { Pressable, Text } = require("react-native")
  return ({ label, onInspected }: any) =>
    React.createElement(
      Pressable,
      { onPress: () => onInspected(true) },
      React.createElement(Text, null, "Inspect " + label),
    )
})
const application = (reference = "PASS-0000001") => ({
  id: 1,
  reference,
  revision: 4,
  status: "under_review",
  corrections: {},
  reviewed_sections: [],
  decision_reason: null,
  parking_eligible: false,
  parking_blockers: ["Application under review."],
  findings: [],
  identity: {
    name: "Test Applicant",
    first_name: "Test",
    last_name: "Applicant",
    email: "test@dyci.edu.ph",
    user_code: "2026-01234",
    department: "Engineering",
  },
  license: {
    number: "N01-23-456789",
    birth_date: "2000-04-18",
    expiry_date: "2030-04-18",
    status: "pending_review",
  },
  vehicle: {
    plate_number: "ABC1234",
    make: "TOYOTA",
    model: "VIOS",
    color: "WHITE",
    registration_valid_from: "2026-01-01",
    registration_valid_until: "2030-12-31",
    ownership_relationship: "owner",
  },
  documents: ["identity", "license", "or", "cr"].map((kind) => ({
    kind,
    path: "/registration/applications/1/documents/" + kind,
  })),
})
beforeEach(() => {
  jest.clearAllMocks()
  mockRole = "student"
  mockId = "1"
  ;(api as jest.Mock).mockImplementation(async (path: string) => ({
    data: path.includes("/applications?") ? [application()] : application(),
  }))
})

test("an applicant sees one status tracker and no reviewer approval controls", async () => {
  await render(<RegistrationWorkspace />)
  await screen.findByText(/PASS-0000001/)
  expect(screen.getByText("Application under review.")).toBeTruthy()
  expect(screen.queryByText("Approve complete application")).toBeNull()
  expect(screen.queryByText("Review complete application")).toBeNull()
})

test("renewal bundles both selected documents into one review package", async () => {
  const current = { ...application(), status: "approved" }
  ;(api as jest.Mock).mockImplementation(async () => ({data: current}))
  await render(<RegistrationWorkspace />)
  await screen.findByText(/PASS-0000001/)
  expect(screen.getByText("Start renewal package")).toBeDisabled()
  await fireEvent.press(screen.getByText("Include: License"))
  await fireEvent.press(screen.getByText("Include: OR/CR"))
  await fireEvent.press(screen.getByText("Start renewal package"))
  const calls = (api as jest.Mock).mock.calls.filter(([path]) => path.endsWith("/start-renewal"))
  expect(calls).toHaveLength(1)
  expect(calls[0][1].json).toEqual({revision: 4, sections: ["license", "vehicle"]})
})

test("Admin must inspect four original documents and cannot submit duplicate decisions", async () => {
  mockRole = "admin"
  await render(<RegistrationWorkspace />)
  await fireEvent.press(await screen.findByText("Review complete application"))
  await fireEvent.changeText(
    screen.getByLabelText("Decision reason"),
    "Compared original identity, license and OR/CR.",
  )
  expect(screen.getByText("Approve complete application")).toBeDisabled()
  for (const kind of ["identity", "license", "or", "cr"])
    await fireEvent.press(screen.getByText("Inspect " + kind))
  for (const button of screen.getAllByText(
    "Confirm original section inspected",
  ))
    await fireEvent.press(button)
  const button = screen.getByRole("button", {
    name: "Approve complete application",
  })
  expect(button).not.toBeDisabled()
  await act(async () => {
    mockDecision.press!()
    mockDecision.press!()
  })
  const decisions = (api as jest.Mock).mock.calls.filter(([path]) =>
    path.endsWith("/review"),
  )
  expect(decisions).toHaveLength(1)
  expect(decisions[0][1].json).toMatchObject({
    revision: 4,
    decision: "approve",
    confirmed_sections: ["identity", "license", "vehicle"],
  })
})

test("a late old-account application cannot populate the next account tracker", async () => {
  let finish: (value: unknown) => void
  const pending = new Promise((resolve) => {
    finish = resolve
  })
  ;(api as jest.Mock)
    .mockReturnValueOnce(pending)
    .mockResolvedValue({ data: application("PASS-NEW") })
  const view = await render(<RegistrationWorkspace />)
  mockId = "2"
  await view.rerender(<RegistrationWorkspace />)
  await screen.findByText(/PASS-NEW/)
  await act(async () => {
    finish({ data: application("PASS-OLD-PRIVATE") })
  })
  expect(screen.queryByText(/PASS-OLD-PRIVATE/)).toBeNull()
  expect(screen.getByText(/PASS-NEW/)).toBeTruthy()
})
