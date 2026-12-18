import Link from "next/link";
import { ArrowUpRight, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PatientAiTriagePage() {
  return (
    <section className="mx-auto max-w-3xl rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl shadow-slate-950/20 md:p-8">
      <div className="mb-5 flex size-12 items-center justify-center rounded-xl border border-teal-400/20 bg-teal-400/10 text-teal-300">
        <Bot className="size-6" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-semibold text-slate-100">
        AI health triage
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
        Describe your symptoms to receive preliminary guidance and a suggested
        medical specialty. This is not a diagnosis or a substitute for emergency
        care.
      </p>
      <Button
        render={<Link href="/ai-assistant" />}
        className="mt-6 gap-2 bg-teal-600 text-white hover:bg-teal-500"
      >
        Open AI assistant
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </Button>
    </section>
  );
}
