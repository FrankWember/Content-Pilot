import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CheckCircle2, Rss, ShieldCheck, Sparkles, Wand2 } from "lucide-react";

import { createServerClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/motion/reveal";

const STEPS = [
  {
    icon: Rss,
    title: "Connect your sources",
    description:
      "Add the RSS feeds you already read — industry news, competitors, your own blog. Up to a handful of feeds is plenty.",
  },
  {
    icon: Wand2,
    title: "Set your voice & goal",
    description:
      "Tell ContentPilot your brand's tone, audience, banned topics, and whether you're optimizing for engagement, conversion, or authority.",
  },
  {
    icon: CheckCircle2,
    title: "Review daily drafts",
    description:
      "Each morning, fresh drafts are waiting — grounded in real articles, written in your voice. Edit, approve, and copy to LinkedIn.",
  },
];

const VALUES = [
  {
    icon: Sparkles,
    title: "Synthesis, not paraphrase",
    description:
      "Drafts add perspective on top of source articles — never a reworded summary of someone else's sentences.",
  },
  {
    icon: Wand2,
    title: "Actually your voice",
    description:
      "Every draft respects the tone, audience, and boundaries you define — including topics you never want touched.",
  },
  {
    icon: ShieldCheck,
    title: "You're always in control",
    description:
      "Nothing posts itself. You review, edit, and copy each draft to LinkedIn yourself — ContentPilot never touches your account.",
  },
];

export default async function Home() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/drafts");

  return (
    <main className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[900px] bg-[url('/backdrop.svg')] bg-cover bg-top"
      />

      <header className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </span>
          ContentPilot
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/login">Sign in</Link>
        </Button>
      </header>

      {/* Hero */}
      <section className="relative mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-12 lg:grid-cols-2 lg:pb-32 lg:pt-20">
        <Reveal>
          <Badge variant="secondary" className="mb-5 font-normal">
            Source-grounded LinkedIn drafts
          </Badge>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Your feeds become{" "}
            <span className="text-primary">on-brand LinkedIn drafts</span>,
            every day.
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted-foreground">
            ContentPilot reads the articles you already follow and turns them
            into LinkedIn posts written in your brand voice — ready for you to
            review, tweak, and share.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href="/login">
                Get started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="#how-it-works">See how it works</Link>
            </Button>
          </div>
        </Reveal>

        <Reveal delay={0.15}>
          <div className="relative">
            <div className="absolute -inset-4 -z-10 rounded-3xl bg-gradient-to-br from-primary/15 to-transparent blur-2xl" />
            <div className="rounded-2xl border bg-card p-5 shadow-xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Thought leadership</Badge>
                <Badge variant="outline">Pending</Badge>
                <span className="ml-auto text-xs text-muted-foreground">
                  Today
                </span>
              </div>
              <p className="mt-3 truncate text-sm text-muted-foreground">
                Source: Why supply chains are getting shorter ↗
              </p>
              <div className="mt-4 space-y-2 rounded-lg border bg-background p-4 text-sm leading-relaxed">
                <p className="font-medium">
                  Everyone&apos;s optimizing supply chains for cost. We should
                  be optimizing for recovery time.
                </p>
                <p className="text-muted-foreground">
                  A regional manufacturer I read about this week cut supplier
                  count by 40% — and cut disruption recovery time by more
                  than half. Resilience isn&apos;t the opposite of
                  efficiency. It&apos;s the next stage of it…
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <Button size="sm" tabIndex={-1}>
                  Copy for LinkedIn
                </Button>
                <Button size="sm" variant="outline" tabIndex={-1}>
                  Approve
                </Button>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="relative mx-auto max-w-6xl px-6 py-20 scroll-mt-16">
        <Reveal>
          <h2 className="text-center text-3xl font-bold tracking-tight">
            How it works
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
            Three steps between the articles you follow and a post you&apos;re
            proud to publish.
          </p>
        </Reveal>
        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <Reveal key={step.title} delay={i * 0.1}>
              <div className="rounded-xl border bg-card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <step.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Value props */}
      <section className="relative mx-auto max-w-6xl px-6 py-20">
        <Reveal>
          <h2 className="text-center text-3xl font-bold tracking-tight">
            Built on one bet: good drafts get posted
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
            Not AI slop dressed up as thought leadership — drafts grounded in
            real sources, in your actual voice.
          </p>
        </Reveal>
        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {VALUES.map((value, i) => (
            <Reveal key={value.title} delay={i * 0.1}>
              <div className="flex flex-col items-center text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <value.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-semibold">{value.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  {value.description}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative mx-auto max-w-6xl px-6 pb-24">
        <Reveal>
          <div className="rounded-2xl bg-primary px-8 py-14 text-center text-primary-foreground">
            <h2 className="text-3xl font-bold tracking-tight">
              Turn today&apos;s reading into tomorrow&apos;s post
            </h2>
            <p className="mx-auto mt-3 max-w-md text-primary-foreground/80">
              Free to try. No credit card, no auto-posting — you stay in
              control of everything that goes out.
            </p>
            <Button asChild size="lg" variant="secondary" className="mt-7">
              <Link href="/login">
                Get started
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </Reveal>
      </section>

      <footer className="relative border-t px-6 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 text-sm text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} ContentPilot</span>
          <span>Built for businesses that already read the news.</span>
        </div>
      </footer>
    </main>
  );
}
