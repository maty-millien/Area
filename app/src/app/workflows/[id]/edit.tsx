import { useLocalSearchParams } from "expo-router"

import { BuilderScreen } from "../../../components/builder/builder-screen"

export default function EditWorkflow() {
  const { id, created } = useLocalSearchParams<{
    id: string
    created?: string
  }>()
  return <BuilderScreen workflowId={id} created={created === "1"} />
}
