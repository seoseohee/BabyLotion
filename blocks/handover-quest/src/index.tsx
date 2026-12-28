import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import { createRoot } from "react-dom/client"
import { NotionApp } from "./notion"
import "./style.css"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")
createRoot(root).render(
  <NotionCustomBlock>
    <NotionApp />
  </NotionCustomBlock>,
)
