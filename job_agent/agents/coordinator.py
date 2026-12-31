"""The Coordinator: a LangGraph graph that decides which agent works next.

    .venv/bin/python -m job_agent.agents.coordinator "Find head of product roles in London and prepare 2 applications"

planning -> find -> match -> apply -> check -> report

Each agent is handed only its own MCP tools. No agent has a tool that sends anything.
"""
import argparse
import asyncio
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from job_agent.agents import applier, checker, finder, matcher, reader
from job_agent.agents.common import MODEL, call, chat, mcp_tools, only

TOOLS = {
    "finder": ("search_jobs",),
    "matcher": ("get_job", "save_score"),
    "applier": ("start_draft", "get_job", "save_form", "get_draft", "save_draft"),
    "checker": ("get_draft", "save_draft", "mark_ready"),
}
GOOD_ENOUGH = 55  # no application is prepared for a job scoring less
TRIES = 15  # how far down the ranking to look for forms that can be read


class State(TypedDict, total=False):
    request: str
    jobs_limit: int
    profile: dict
    plan: finder.Plan
    widened: bool
    jobs: list
    ranked: list
    drafts: list
    by_hand: list
    report: str


def build(tools: dict, model, say=print, read_form=None):
    """The graph. Tools and model are passed in, so tests can use stand-ins."""
    mine = {agent: only(tools, *names) for agent, names in TOOLS.items()}

    async def planning(state: State) -> State:
        wanted = await finder.plan(model, state["request"], state["profile"]["resume"])
        say(f"Finder: searching {wanted.searches} and {len(wanted.titles)} titles in {wanted.places}")
        return {"plan": wanted}

    async def find(state: State) -> State:
        jobs = await finder.find(mine["finder"], state["plan"], state.get("jobs_limit", 40))
        say(f"Finder: {len(jobs)} jobs")
        return {"jobs": jobs}

    async def widen(state: State) -> State:
        """Nothing found: drop the place limit once by searching the whole country."""
        say("Coordinator: nothing there, searching the whole UK")
        return {"plan": state["plan"].model_copy(update={"places": [""]}), "widened": True}

    def after_find(state: State) -> str:
        if state["jobs"]:
            return "match"
        return "report" if state.get("widened") else "widen"

    async def match(state: State) -> State:
        ranked = await matcher.score_jobs(mine["matcher"], model, state["profile"], state["jobs"], state["plan"].places)
        say(f"Matcher: scored {len(ranked)}")
        return {"ranked": ranked}

    def after_match(state: State) -> str:
        return "apply" if state["plan"].prepare else "report"

    async def apply(state: State) -> State:
        drafts, by_hand, wanted = [], [], state["plan"].prepare
        for job in [j for j in state["ranked"] if j["score"] >= GOOD_ENOUGH][:TRIES]:
            if len(drafts) == wanted:
                break
            try:
                draft = await applier.prepare(mine["applier"], model, state["profile"], job, read_form)
            except Exception as error:  # one advert that has closed must not end the run
                say(f"Applier: could not prepare {job['title']} at {job['company']} ({type(error).__name__})")
                continue
            if draft is None:
                by_hand.append(job)
            elif draft["status"] != "applied":
                say(f"Applier: drafted {job['title']} at {job['company']}")
                drafts.append(draft)
        return {"drafts": drafts, "by_hand": by_hand}

    async def check(state: State) -> State:
        checked = [await checker.check(mine["checker"], model, state["profile"], d) for d in state["drafts"]]
        for d in checked:
            say(f"Checker: {d['company']} is {d['status']}")
        return {"drafts": checked}

    async def report(state: State) -> State:
        return {"report": summary(state)}

    graph = StateGraph(State)
    for node in (planning, find, widen, match, apply, check, report):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "planning")
    graph.add_edge("planning", "find")
    graph.add_conditional_edges("find", after_find, ["match", "widen", "report"])
    graph.add_edge("widen", "find")
    graph.add_conditional_edges("match", after_match, ["apply", "report"])
    graph.add_edge("apply", "check")
    graph.add_edge("check", "report")
    graph.add_edge("report", END)
    return graph.compile()


def summary(state: State) -> str:
    ranked = state.get("ranked") or []
    if not ranked:
        return "No jobs found."
    lines = ["", "Best matches:"]
    lines += [f"  {j['score']:>3}  {j['title']} | {j['company']}" for j in ranked[:8]]
    if state.get("drafts"):
        lines += ["", "Prepared (nothing has been sent; open the Applications page):"]
        for d in state["drafts"]:
            lines.append(f"  [{d['status']}] {d['title']} | {d['company']}: "
                         f"{len(d['drafted']) - d['removed']} answer(s) drafted, {d['removed']} removed by the Checker")
            lines += [f"      you need to answer: {label}" for label in d["missing"]]
    if state.get("by_hand"):
        lines += ["", "Good matches whose forms cannot be read, so apply on the site:"]
        lines += [f"  {j['score']:>3}  {j['title']} | {j['company']}" + (f" ({j['form']})" if j.get("form") else "")
                  for j in state["by_hand"][:5]]
    if state["plan"].prepare and not state.get("drafts"):
        lines += ["", f"No application was prepared: no readable form among matches scoring {GOOD_ENOUGH} or more."]
    return "\n".join(lines)


async def run(request: str, jobs_limit: int, model_name: str) -> str:
    model = chat(model_name)
    async with mcp_tools() as tools:
        profile = (await call(tools, "get_profile"))[0]
        if not profile["resume"]:
            raise SystemExit("No résumé to match against. Upload one on the Profile page.")
        async def read_form(url: str) -> dict:  # the browser library cannot run inside the event loop
            return await asyncio.to_thread(reader.read, url, model)

        graph = build(tools, model, say=lambda line: print(line, flush=True), read_form=read_form)
        final = await graph.ainvoke({"request": request, "jobs_limit": jobs_limit, "profile": profile})
    return final["report"]


def main() -> None:
    args = argparse.ArgumentParser()
    args.add_argument("request", help="what you want, in plain words")
    args.add_argument("--jobs", type=int, default=40, help="most jobs to score")
    args.add_argument("--model", default=MODEL)
    a = args.parse_args()
    print(asyncio.run(run(a.request, min(a.jobs, 100), a.model)))


if __name__ == "__main__":
    main()
