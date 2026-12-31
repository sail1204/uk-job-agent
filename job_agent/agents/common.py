"""What every agent shares: the MCP connection, the model key, and reading tool results."""
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path

from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain_mcp_adapters.tools import load_mcp_tools
from langchain_openai import ChatOpenAI

ROOT = Path(__file__).resolve().parents[2]
MODEL = "gpt-4o-mini"


def parse(result) -> list:
    """Tool results arrive as text blocks, one JSON value each."""
    blocks = result if isinstance(result, list) else [result]
    values = []
    for block in blocks:
        text = block["text"] if isinstance(block, dict) else block
        try:
            values.append(json.loads(text))
        except json.JSONDecodeError:  # a tool that answers with plain words
            values.append(text)
    return values


async def call(tools: dict, name: str, **arguments) -> list:
    return parse(await tools[name].ainvoke(arguments))


def only(tools: dict, *names: str) -> dict:
    """The tools one agent is allowed to use. It cannot reach the others."""
    return {name: tools[name] for name in names}


def load_key() -> None:
    for line in (ROOT / "web" / ".env").read_text().splitlines():
        name, _, value = line.partition("=")
        if name == "OPENAI_API_KEY" and value.strip():
            os.environ.setdefault(name, value.strip().strip("\"'"))


def chat(model_name: str = MODEL) -> ChatOpenAI:
    load_key()
    return ChatOpenAI(model=model_name, temperature=0, timeout=60)


@asynccontextmanager
async def mcp_tools():
    """Start the MCP server and yield its tools by name."""
    server = {"transport": "stdio", "command": str(ROOT / ".venv" / "bin" / "python"),
              "args": ["-m", "job_agent.server.mcp_server"], "cwd": str(ROOT),
              # The server is given the database to use, and no model key.
              "env": {k: v for k, v in os.environ.items() if k != "OPENAI_API_KEY"}}
    async with MultiServerMCPClient({"jobs": server}).session("jobs") as session:
        yield {t.name: t for t in await load_mcp_tools(session)}
