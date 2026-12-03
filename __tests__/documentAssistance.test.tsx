import React from "react"
import { fireEvent, render, screen } from "@testing-library/react-native"
import DocumentAssistancePanel, { type AssistanceReport } from "../src/components/DocumentAssistancePanel"

jest.mock("react-native-safe-area-context", () => ({useSafeAreaInsets: () => ({top:0,bottom:0,left:0,right:0})}))
const report: AssistanceReport = {version: "ocr-assistance-v1", advisory_only: true, documents: [{kind: "or", label: "OR", reading_status: "read", issues: [], comparisons: [{field: "registration_valid_until", label: "Registration valid until", read: "2030-12-31", submitted: null, status: "suggested"}]}]}

test("readings are advisory and applied only by an explicit tap", async () => {
  const use = jest.fn()
  await render(<DocumentAssistancePanel report={report} onUse={use} claims={{or: {registration_valid_until: "2031-12-31"}}} />)
  expect(use).not.toHaveBeenCalled()
  await fireEvent.press(screen.getByText(/OR · Text extracted/))
  expect(screen.getByText(/Compare with original/)).toBeTruthy()
  expect(screen.getByText("Submitted details: 2031-12-31")).toBeTruthy()
  await fireEvent.press(screen.getByText("Use suggestion for Registration valid until"))
  expect(use).toHaveBeenCalledWith("registration_valid_until", "2030-12-31", "or")
  expect(screen.queryByText("Approve")).toBeNull()
})

test("an unavailable reading offers no invented suggestion", async () => {
  await render(<DocumentAssistancePanel report={{...report, documents: [{...report.documents[0], reading_status: "unavailable", comparisons: [{...report.documents[0].comparisons[0], read: null, status: "not_read"}]}]}} onUse={jest.fn()} />)
  await fireEvent.press(screen.getByText("OR · Reader unavailable"))
  expect(screen.queryByText("Use suggestion for Registration valid until")).toBeNull()
  expect(screen.getByText("OCR reading: Not read")).toBeTruthy()
})
