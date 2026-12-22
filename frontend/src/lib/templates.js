import { FileText, ListChecks, PenLine, GraduationCap, ClipboardList, Sparkles } from "lucide-react";

export const BUILTIN_TEMPLATES = [
  {
    id: "brief", name: "Executive Brief", icon: FileText, builtin: true,
    description: "One-page summary for decision makers",
    prompt: "Write an executive brief of this transcript. Sections: TL;DR (2-3 sentences), Key Points (bullets), Decisions Made, Risks & Open Questions, Next Steps. Be concise and business-ready.",
  },
  {
    id: "action_items", name: "Action Items", icon: ListChecks, builtin: true,
    description: "Owners, deadlines and priorities",
    prompt: "Extract every action item. Output a Markdown table with columns: # | Task | Owner | Due | Priority | Timestamp. Use 'Unassigned' or '—' when unknown. Then add a short 'Follow-ups to confirm' list.",
  },
  {
    id: "blog_post", name: "Blog Post", icon: PenLine, builtin: true,
    description: "Publish-ready article from the conversation",
    prompt: "Turn this transcript into an engaging, well-structured blog post. Include a compelling title, a hook intro, H2 sections with clear takeaways, one pull-quote from the transcript, and a conclusion with a call to action.",
  },
  {
    id: "study_notes", name: "Study Notes", icon: GraduationCap, builtin: true,
    description: "Concepts, definitions and review questions",
    prompt: "Create study notes from this transcript: Overview, Key Concepts (with short definitions), Detailed Notes organised by topic, Examples mentioned, a Summary, and 5 review questions with answers.",
  },
  {
    id: "meeting_minutes", name: "Meeting Minutes", icon: ClipboardList, builtin: true,
    description: "Formal minutes with agenda and outcomes",
    prompt: "Write formal meeting minutes: Attendees (if identifiable), Agenda topics discussed, Discussion summary per topic, Decisions, Action items with owners, and Next meeting notes.",
  },
];

export const templateIcon = (t) => t?.icon || Sparkles;

export function buildDocMessages(template, transcript, extra) {
  return [
    {
      role: "system",
      content: "You are Sonexa, an assistant that turns transcripts into polished, structured business documents. Output clean GitHub-flavoured Markdown only. Never invent facts that are not in the transcript.",
    },
    { role: "user", content: `${template.prompt}${extra ? `\n\nAdditional instructions: ${extra}` : ""}\n\nTRANSCRIPT:\n${transcript.slice(0, 120000)}` },
  ];
}
