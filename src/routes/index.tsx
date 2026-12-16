import { createFileRoute } from "@tanstack/react-router"
import { FieldEar } from "@/components/field-ear"

export const Route = createFileRoute("/")({ component: Home })

function Home() {
  return <FieldEar />
}
