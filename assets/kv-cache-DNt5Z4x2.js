import{a as $n,s as eo,M as no}from"./code-highlight-DJ3qZSC0.js";const oo=`from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Protocol

Tensor = Any
KVTensor = tuple[Tensor, Tensor]  # packed (k, v) pair
TOKENS_PER_BLOCK = 4


@dataclass
class KVBlock:
    """One fixed-size physical block of cached K/V pairs."""

    block_id: int
    refs: int = 1
    slots: list[KVTensor | None] = field(
        default_factory=lambda: [None] * TOKENS_PER_BLOCK
    )

    @property
    def fill(self) -> int:
        """Number of occupied slots in this block."""
        return sum(slot is not None for slot in self.slots)


@dataclass
class Sequence:
    """One request's token state and logical-to-physical block table."""

    tokens: list[int]
    block_table: list[int] = field(default_factory=list)
    num_tokens: int = 0
    state: str = "waiting"    # waiting -> decoding -> finished
    block_pool: BlockPool | None = None
    max_new_tokens: int = 1
    produced: int = 0
    next_token: int = 0
    request_id: str = ""
    prompt_len: int = 0

    @property
    def is_prefill(self) -> bool:
        """True while the prompt still has unprocessed tokens."""
        return self.state == "waiting"

    @property
    def finished(self) -> bool:
        """True after EOS or the max-new-token limit."""
        return self.state == "finished"

    async def prefill(self, chunk_size: int) -> None:
        """Process up to chunk_size prompt tokens and append their KV."""
        from .paged_attention import append_kv

        if self.block_pool is None:
            raise RuntimeError("sequence has no block pool")
        while self.num_tokens < len(self.tokens):
            end = min(self.num_tokens + chunk_size, len(self.tokens))
            while self.num_tokens < end:
                token_id = self.tokens[self.num_tokens]
                append_kv(self, project_kv(token_id), self.block_pool)
        self.state = "decoding"

    async def decode(self) -> None:
        """Generate one token and append its KV; update finished state."""
        from .paged_attention import append_kv

        if self.finished:
            return
        if self.block_pool is None:
            raise RuntimeError("sequence has no block pool")
        token_id = self.next_token + self.produced
        self.tokens.append(token_id)
        append_kv(self, project_kv(token_id), self.block_pool)
        self.produced += 1
        self.state = "finished" if self.produced >= self.max_new_tokens else "decoding"


def project_kv(token_id: int) -> KVTensor:
    """Toy projection: one deterministic (k, v) pair per token."""
    return (token_id, token_id * 2 + 1)


class BlockPool(Protocol):
    """Allocator and refcount owner for physical KV blocks."""

    def __getitem__(self, block_id: int) -> KVBlock: ...
    def allocate_block(self) -> int: ...
    def retain_blocks(self, block_ids: list[int]) -> None: ...
    def free_block(self, block_id: int) -> None: ...
    def free_sequence(self, sequence: Sequence) -> None: ...
    def can_allocate(self, sequence: Sequence) -> bool: ...


@dataclass
class RadixNode:
    """One radix-tree edge: a token range and the KV blocks covering it."""

    token_ids: list[int]
    block_ids: list[int]
    children: dict[int, "RadixNode"]
    ref_count: int = 0
    last_access_time: int = 0
`,io=`from .core_objects import (
    BlockPool,
    KVBlock,
    KVTensor,
    Sequence,
    TOKENS_PER_BLOCK,
)


def copy_block(source: KVBlock, target: KVBlock) -> None:
    """Copy cached slots from one physical block into another."""
    target.slots = list(source.slots)


def ensure_writable_block(
    sequence: Sequence,
    logical_block: int,
    block_pool: BlockPool,
) -> int:
    """Return a block safe to modify; copy only if it is shared."""
    block_id = sequence.block_table[logical_block]
    block = block_pool[block_id]

    # Fast path: a private block can be written in place.
    if block.refs == 1:
        return block_id

    private_id = block_pool.allocate_block()
    copy_block(source=block, target=block_pool[private_id])
    block.refs -= 1
    sequence.block_table[logical_block] = private_id
    return private_id


def write_kv(
    sequence: Sequence,
    logical_block: int,
    token_position: int,
    kv: KVTensor,
    block_pool: BlockPool,
) -> None:
    """Write one packed KV pair into a logical block, copying it if shared."""
    block_id = ensure_writable_block(
        sequence=sequence,
        logical_block=logical_block,
        block_pool=block_pool,
    )
    block_pool[block_id].slots[token_position % TOKENS_PER_BLOCK] = kv


def append_kv(
    sequence: Sequence,
    kv: KVTensor,
    block_pool: BlockPool,
) -> None:
    """Append one packed KV pair at the sequence's next token position."""
    # Cross a block boundary. The block may already be reserved by a
    # prefill worker; only allocate when the table is short.
    if sequence.num_tokens % TOKENS_PER_BLOCK == 0:
        logical_block = sequence.num_tokens // TOKENS_PER_BLOCK
        if logical_block == len(sequence.block_table):
            sequence.block_table.append(block_pool.allocate_block())

    logical_block = sequence.num_tokens // TOKENS_PER_BLOCK
    write_kv(
        sequence=sequence,
        logical_block=logical_block,
        token_position=sequence.num_tokens,
        kv=kv,
        block_pool=block_pool,
    )
    sequence.num_tokens += 1
`,to=`from math import ceil

from .core_objects import BlockPool, RadixNode, TOKENS_PER_BLOCK


def longest_common_prefix(left: list[int], right: list[int]) -> int:
    """Length of the longest shared prefix between two token lists."""
    limit = min(len(left), len(right))
    matched = 0
    while matched < limit and left[matched] == right[matched]:
        matched += 1
    return matched


def split_edge(
    parent: RadixNode,
    node: RadixNode,
    prefix_length: int,
) -> RadixNode:
    """Split a compressed edge and return the shared-prefix node."""
    if prefix_length >= len(node.token_ids):
        return node
    suffix = node.token_ids[prefix_length:]
    original_blocks = node.block_ids
    split_block = prefix_length // TOKENS_PER_BLOCK

    child = RadixNode(
        token_ids=suffix,
        block_ids=original_blocks[split_block:],
        children=node.children,
        ref_count=node.ref_count,
        last_access_time=node.last_access_time,
    )
    node.token_ids = node.token_ids[:prefix_length]
    node.block_ids = original_blocks[: split_block + 1]
    node.children = {suffix[0]: child}
    parent.children[node.token_ids[0]] = node
    return node


def allocate_blocks(
    block_pool: BlockPool,
    token_count: int,
) -> list[int]:
    """Allocate enough physical blocks to cover a token suffix."""
    count = ceil(token_count / TOKENS_PER_BLOCK)
    return [block_pool.allocate_block() for _ in range(count)]


def match_prefix(
    root: RadixNode,
    token_ids: list[int],
) -> tuple[RadixNode, int]:
    """Return the deepest cached prefix node and its token count."""
    node, matched = root, 0
    while matched < len(token_ids):
        child = node.children.get(token_ids[matched])
        if child is None:
            break
        common = longest_common_prefix(
            left=child.token_ids,
            right=token_ids[matched:],
        )
        if common == 0:
            break
        if common < len(child.token_ids):
            child = split_edge(node, child, common)
        node, matched = child, matched + common
    return node, matched


def insert(
    node: RadixNode,
    token_ids: list[int],
    matched: int,
    block_ids: list[int],
) -> RadixNode:
    """Attach the uncached suffix below the matched node."""
    suffix = token_ids[matched:]
    if not suffix:
        return node
    child = RadixNode(
        token_ids=suffix,
        block_ids=block_ids[matched // TOKENS_PER_BLOCK:],
        children={},
    )
    node.children[suffix[0]] = child
    return child


class PrefixCache:
    """Block-aligned radix index over prompt prefixes."""

    def __init__(self) -> None:
        self.root = RadixNode(token_ids=[], block_ids=[], children={})

    def match(self, token_ids: list[int]) -> tuple[RadixNode, int]:
        return match_prefix(self.root, token_ids)

    def insert(self, token_ids: list[int], block_ids: list[int]) -> None:
        node, matched = self.match(token_ids)
        insert(node, token_ids, matched, block_ids)
`,lo=`import asyncio
from collections import deque

from .core_objects import BlockPool, Sequence

PREFILL_CHUNK_SIZE = 256


async def advance(
    sequence: Sequence,
    block_pool: BlockPool,
) -> None:
    """Advance one sequence; await only its own phase."""
    if sequence.finished:
        return
    if sequence.is_prefill:
        await sequence.prefill(chunk_size=PREFILL_CHUNK_SIZE)
    else:
        await sequence.decode()
    # Retirement is the serving loop's job, after the result is delivered.


async def scheduler_loop(
    running: list[Sequence],
    waiting: deque[Sequence],
    block_pool: BlockPool,
) -> None:
    """Submit independent work and admit waiting requests each iteration."""
    while running or waiting:
        tasks = [
            asyncio.create_task(advance(sequence, block_pool))
            for sequence in running
            if not sequence.finished
        ]
        if tasks:
            await asyncio.gather(*tasks)

        while waiting and block_pool.can_allocate(waiting[0]):
            running.append(waiting.popleft())

        if not tasks and not waiting:
            break
        await asyncio.sleep(0)
`,so=`import asyncio
from math import ceil

from .core_objects import BlockPool, Sequence
from .paged_attention import TOKENS_PER_BLOCK


async def prefill(
    prompt_token_ids: list[int],
    block_ids: list[int],
    block_pool: BlockPool,
) -> Sequence:
    """Run the prompt through the model and fill its KV blocks."""
    sequence = Sequence(
        tokens=prompt_token_ids,
        block_table=block_ids,
        block_pool=block_pool,
        state="waiting",
        prompt_len=len(prompt_token_ids),
    )
    await sequence.prefill(chunk_size=len(prompt_token_ids))
    return sequence


async def send_kv(block_ids: list[int], decode_worker: "DecodeWorker") -> None:
    """Send KV blocks and their table to a decode worker."""
    await asyncio.sleep(0)  # the transfer itself is device/network work
    decode_worker.block_ids = list(block_ids)


async def prefill_worker(
    prompt_token_ids: list[int],
    block_pool: BlockPool,
    decode_worker_handle: "DecodeWorker",
) -> tuple[Sequence, asyncio.Task]:
    """Prefill a prompt and start the KV transfer without blocking."""
    block_count = ceil(len(prompt_token_ids) / TOKENS_PER_BLOCK)
    block_ids = [block_pool.allocate_block() for _ in range(block_count)]
    sequence = await prefill(prompt_token_ids, block_ids, block_pool)
    transfer_task = asyncio.create_task(
        send_kv(block_ids=block_ids, decode_worker=decode_worker_handle)
    )
    return sequence, transfer_task


class DecodeWorker:
    """Receive a block table, then decode against the transferred KV."""

    def __init__(self, block_pool: BlockPool, max_new_tokens: int = 1) -> None:
        self.block_pool = block_pool
        self.max_new_tokens = max_new_tokens
        self.block_ids: list[int] = []

    async def run(self, transfer_task: asyncio.Task) -> Sequence:
        await transfer_task
        sequence = Sequence(
            tokens=[],
            block_table=list(self.block_ids),
            num_tokens=sum(self.block_pool[i].fill for i in self.block_ids),
            state="decoding",
            block_pool=self.block_pool,
            max_new_tokens=self.max_new_tokens,
        )
        while not sequence.finished:
            await sequence.decode()
        return sequence
`,Pe={coreObjects:oo.trim(),pagedAttention:io.trim(),radixAttention:to.trim(),scheduler:lo.trim(),handoff:so.trim()},co=[{blocks:[{id:0,refs:0,fill:0,owners:[]},{id:1,refs:0,fill:0,owners:[]},{id:2,refs:0,fill:0,owners:[]},{id:3,refs:0,fill:0,owners:[]},{id:4,refs:0,fill:0,owners:[]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[],log:[]},{blocks:[{id:0,refs:1,fill:4,owners:["A"]},{id:1,refs:1,fill:2,owners:["A"]},{id:2,refs:0,fill:0,owners:[]},{id:3,refs:0,fill:0,owners:[]},{id:4,refs:0,fill:0,owners:[]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:0,table:[0,1],phase:"decode"}],log:["A prefill complete → blocks 0–1"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:2,fill:2,owners:["A","B"]},{id:2,refs:0,fill:0,owners:[]},{id:3,refs:0,fill:0,owners:[]},{id:4,refs:0,fill:0,owners:[]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:0,table:[0,1],phase:"decode"},{id:"B",promptLen:6,decodeTotal:2,produced:0,table:[0,1],phase:"decode"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:1,fill:2,owners:["B"]},{id:2,refs:1,fill:3,owners:["A"]},{id:3,refs:0,fill:0,owners:[]},{id:4,refs:0,fill:0,owners:[]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:1,table:[0,2],phase:"decode"},{id:"B",promptLen:6,decodeTotal:2,produced:0,table:[0,1],phase:"decode"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1","A decode · COW block 1 → 2"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:1,fill:3,owners:["B"]},{id:2,refs:1,fill:3,owners:["A"]},{id:3,refs:0,fill:0,owners:[]},{id:4,refs:0,fill:0,owners:[]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:1,table:[0,2],phase:"decode"},{id:"B",promptLen:6,decodeTotal:2,produced:1,table:[0,1],phase:"decode"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1","A decode · COW block 1 → 2","B decode · writes block 1 in place"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:1,fill:3,owners:["B"]},{id:2,refs:1,fill:4,owners:["A"]},{id:3,refs:0,fill:0,owners:[]},{id:4,refs:0,fill:0,owners:[]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:2,table:[0,2],phase:"done"},{id:"B",promptLen:6,decodeTotal:2,produced:1,table:[0,1],phase:"decode"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1","A decode · COW block 1 → 2","B decode · writes block 1 in place","A hits max_new_tokens · done"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:1,fill:3,owners:["B"]},{id:2,refs:1,fill:4,owners:["A"]},{id:3,refs:1,fill:4,owners:["C"]},{id:4,refs:1,fill:1,owners:["C"]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:2,table:[0,2],phase:"done"},{id:"B",promptLen:6,decodeTotal:2,produced:1,table:[0,1],phase:"decode"},{id:"C",promptLen:5,decodeTotal:1,produced:0,table:[3,4],phase:"decode"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1","A decode · COW block 1 → 2","B decode · writes block 1 in place","A hits max_new_tokens · done","C prefill complete → blocks 3–4"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:1,fill:3,owners:["B"]},{id:2,refs:1,fill:4,owners:["A"]},{id:3,refs:1,fill:4,owners:["C"]},{id:4,refs:1,fill:2,owners:["C"]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:2,table:[0,2],phase:"done"},{id:"B",promptLen:6,decodeTotal:2,produced:1,table:[0,1],phase:"decode"},{id:"C",promptLen:5,decodeTotal:1,produced:1,table:[3,4],phase:"done"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1","A decode · COW block 1 → 2","B decode · writes block 1 in place","A hits max_new_tokens · done","C prefill complete → blocks 3–4","C decode · done"]},{blocks:[{id:0,refs:2,fill:4,owners:["A","B"]},{id:1,refs:1,fill:4,owners:["B"]},{id:2,refs:1,fill:4,owners:["A"]},{id:3,refs:1,fill:4,owners:["C"]},{id:4,refs:1,fill:2,owners:["C"]},{id:5,refs:0,fill:0,owners:[]},{id:6,refs:0,fill:0,owners:[]},{id:7,refs:0,fill:0,owners:[]}],seqs:[{id:"A",promptLen:6,decodeTotal:2,produced:2,table:[0,2],phase:"done"},{id:"B",promptLen:6,decodeTotal:2,produced:2,table:[0,1],phase:"done"},{id:"C",promptLen:5,decodeTotal:1,produced:1,table:[3,4],phase:"done"}],log:["A prefill complete → blocks 0–1","B prefix hit → shares 0–1","A decode · COW block 1 → 2","B decode · writes block 1 in place","A hits max_new_tokens · done","C prefill complete → blocks 3–4","C decode · done","B decode · done"]}],ao={frames:co},ro="http://www.w3.org/2000/svg",ye=String.raw,e={fg:"#e6edf3",dim:"#8b949e",line:"#2a3140",panel:"#161b22",panel2:"#1c2230",accent:"#58a6ff",ok:"#3fb950",warn:"#d29922",bad:"#f85149",teal:"#39c5cf",purple:"#a371f7"},an=ao.frames,Ce=an.length-1,po=2,Qe=8,Ee=4,xe=12,ze=4,se=["<s>","a","small","model","writes","text","one","token","at","a","time","and"];function ho(...C){let s=2166136261;for(const w of C)s=Math.imul(s^(w|0),16777619),s^=s>>>15;return s>>>0}const ln=(...C)=>ho(...C)/4294967296;function Xe(...C){const s=Math.max(1e-6,ln(...C,977)),w=ln(...C,131);return Math.sqrt(-2*Math.log(s))*Math.cos(2*Math.PI*w)}const sn=new Map;function rn(C,s){const w=sn.get(C);if(w)return w;const q=s();return sn.set(C,q),q}function pn(C){const s=[];let w=0;for(let x=0;x<Qe;x++)s.push(C(x)),w+=s[x]*s[x];const q=Math.sqrt(w)||1;for(let x=0;x<Qe;x++)s[x]/=q;return s}const hn=(C,s,w)=>rn("k:"+C+":"+s+":"+w,()=>pn(q=>Xe(C,s,w,q,11))),fo=(C,s,w)=>rn("q:"+C+":"+s+":"+w,()=>{const q=hn(C,s,Math.max(0,w-1));return pn(x=>.85*q[x]+.55*Xe(C,s,w,x,33))});function fn(C){const s=Math.max(...C),w=C.map(x=>Math.exp(x-s)),q=w.reduce((x,E)=>x+E,0)||1;return w.map(x=>x/q)}const uo=(C,s)=>{let w=0;for(let q=0;q<Qe;q++)w+=C[q]*s[q];return w},mo=3.2;function dn(C,s,w){if(w<0)return[];if(w===0)return[1];const q=fo(C,s,w),x=[];for(let E=0;E<=w;E++)x.push(mo*uo(q,hn(C,s,E)));return fn(x)}function cn(C){const s=C<se.length?se[C]:"",w=se.map((q,x)=>1.4*Xe(C+1,x,71)+(q===s?6:0));return fn(w)}function u(C,s={}){const w=document.createElementNS(ro,C);for(const[q,x]of Object.entries(s))w.setAttribute(q,String(x));return w}function o(C,s,w,q={}){const x=u("text",{x:C,y:s,fill:q.fill??e.dim,"font-size":q.size??11,"text-anchor":q.anchor??"start","font-family":q.mono===!0?"ui-monospace, SFMono-Regular, Menlo, monospace":"inherit"});return q.opacity!==void 0&&x.setAttribute("opacity",String(q.opacity)),q.weight!==void 0&&x.setAttribute("font-weight",String(q.weight)),x.textContent=w,x}function ko(C){const s=[];let w=0;for(;w<C.length;){const q=C[w];if((q==="_"||q==="^")&&w+1<C.length){const x=q==="_"?"sub":"sup";if(w+=1,C[w]==="{"){const E=C.indexOf("}",w),W=C.slice(w+1,E<0?C.length:E);s.push({text:W,kind:x}),w=E<0?C.length:E+1}else s.push({text:C[w],kind:x}),w+=1}else{let x=w;for(;x<C.length&&C[x]!=="_"&&C[x]!=="^";)x+=1;s.push({text:C.slice(w,x),kind:"base"}),w=x}}return s}const go="ui-monospace, SFMono-Regular, Menlo, monospace";function wo(C,s){let w=0;for(const q of C)w+=q.text.length*(q.kind==="base"?s*.6:s*.42);return w}function je(C,s,w,q,x={}){const E=x.size??12,W=ko(q),N=x.align==="center"?s-wo(W,E)/2:s,Q=u("text",{x:N,y:w,"font-size":E,fill:x.color??e.fg,"font-family":go});let te=N,le=0;for(const de of W){const ee=de.kind==="base"?0:de.kind==="sub"?E*.3:-E*.42,Z=u("tspan",{x:te,dy:ee-le,"font-size":de.kind==="base"?E:E*.72});Z.textContent=de.text,Q.appendChild(Z),le=ee,te+=de.text.length*(de.kind==="base"?E*.6:E*.42)}C.appendChild(Q)}function Re(C,s){const w=u("marker",{id:C,viewBox:"0 0 10 10",refX:"9",refY:"5",markerWidth:"5",markerHeight:"5",orient:"auto-start-reverse"});return w.appendChild(u("path",{d:"M 0 0 L 10 5 L 0 10 z",fill:s})),w}function j(C,s,w,q,x,E,W,N=1.2){C.appendChild(u("line",{x1:s,y1:w,x2:q,y2:x,stroke:E,"stroke-width":N,"marker-end":W}))}const bo=720,_o=56;function yo(C){return C.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}function Le(C,s,w){return"<h3>"+C+"</h3><pre><code>"+yo(s)+"</code></pre>"+w}const Co=[{id:"layer",title:"The Transformer Architecture",blurb:"Let [t] denote the sequence [0, ..., T] of indices and t be an element. The input vectors h_[t] go through (1) the normalization layer and the MLP layer that projects to QKV features, (2) causal self-attention across [t], (3) normalization, MLP bottleneck and residual connection",h:710},{id:"next-token-prediction",title:"Next Token Prediction",blurb:"A token is an element of the vocabulary. Every token is mapped to a probability distribution of the next token.",h:380,top:44},{id:"prefill",title:"The Prefill Stage",blurb:"This is the standard forward pass of the transformer on an input sequence with causal attention.",h:640,top:44},{id:"decode",title:"The Decode Stage",blurb:"Each step we sample the next token, then repeat the forward pass with the updated token sequence. We only need to compute the QKV for the new token and its attention to the past, which only needs K and V.",h:640,top:44},{id:"contiguous",title:"The Cost of Contiguity",blurb:"The cache is now the thing to store, and it grows one token at a time. A serving system that gives each request one contiguous buffer has to reserve the longest sequence it might produce up front — so most of the cache is allocated but empty.",h:310,top:44},{id:"paged",title:"PagedAttention: Blocks, Not Buffers",blurb:"PagedAttention cuts the cache into fixed-size physical blocks. Each sequence keeps a block table mapping its logical blocks to blocks anywhere in the pool, so memory is allocated on demand and a sequence's cache never has to be contiguous.",h:430,top:44},{id:"batching",title:"Continuous Batching",blurb:"Once the cache is paged, the scheduler can reconsider the batch on every forward pass. A finished request returns its blocks immediately and a queued request joins the next iteration — no waiting for the slowest sequence to finish.",h:360,top:44},{id:"sharing",title:"Sharing Blocks: Copy-on-Write",blurb:"A block table makes sharing cheap: two requests can point at the same physical block. Each block keeps a reference count, and a write to a shared block triggers copy-on-write — copy the block, update one table, and leave the other request untouched.",h:350,top:44},{id:"radix",title:"RadixAttention: One Tree of Prefixes",blurb:"RadixAttention sits on top of paged blocks: the cache becomes a radix tree keyed by token sequences. A request walks the tree to its longest matching prefix, reuses those KV blocks, and computes only the unmatched suffix. Shared ancestors stay put while leaves are evicted LRU.",h:430,top:44},{id:"disagg",title:"Prefill / Decode Disaggregation",blurb:"Without chunked prefill, a long prompt on a shared worker stalls decode behind it. Chunked prefill interleaves prompt chunks with decode; disaggregation goes further, giving prefill and decode separate pools and handing the prompt's KV blocks from the prefill worker to the decode worker over the interconnect.",h:620,top:44},{id:"pseudocode",title:"Pseudocode: The Serving Loop",blurb:"Every diagram above is a data-structure cartoon. Here is the code behind it: a block table with copy-on-write, a radix prefix matcher, an iteration-level scheduler, and a prefill/decode handoff. The snippets are runnable toy implementations; §12 replays frames generated from them. The links point to production implementations.",h:250,prose:["<p>Toy implementation with lightweight Python types, not drop-in API calls. The snippets are kept as standalone Python files and rendered here verbatim.</p>",Le("Core objects",Pe.coreObjects,'<p class="ill-refs">Types are illustrative; vLLM uses <a href="https://github.com/vllm-project/vllm/blob/main/vllm/v1/core/block_pool.py">KVCacheBlock / BlockPool</a>, SGLang uses <a href="https://github.com/sgl-project/sglang/blob/main/python/sglang/srt/mem_cache/radix_cache.py">TreeNode / RadixKey</a>.</p>'),Le("PagedAttention: block table + copy-on-write",Pe.pagedAttention,'<p class="ill-refs"><a href="https://github.com/vllm-project/vllm/blob/main/vllm/v1/core/kv_cache_manager.py">vLLM KVCacheManager</a> · <a href="https://github.com/vllm-project/vllm/blob/main/vllm/v1/core/block_pool.py">BlockPool</a> · <a href="https://arxiv.org/abs/2309.06180">PagedAttention paper</a></p>'),Le("RadixAttention: longest-prefix match",Pe.radixAttention,'<p class="ill-refs"><a href="https://github.com/sgl-project/sglang/blob/main/python/sglang/srt/mem_cache/radix_cache.py">SGLang radix_cache.py</a> · <a href="https://github.com/sgl-project/sglang/blob/main/python/sglang/srt/managers/scheduler.py">SGLang scheduler.py</a> · <a href="https://arxiv.org/abs/2312.07104">RadixAttention paper</a></p>'),Le("Continuous batching: asynchronous request loops",Pe.scheduler,'<p class="ill-refs"><a href="https://github.com/vllm-project/vllm/blob/main/vllm/v1/core/sched/scheduler.py">vLLM scheduler.py</a> · <a href="https://arxiv.org/abs/2404.14294">DeepSpeed-FastGen / Dynamic SplitFuse</a> · <a href="https://arxiv.org/abs/2403.02310">Sarathi-Serve / chunked prefill</a></p>'),Le("Prefill → decode handoff",Pe.handoff,'<p class="ill-refs"><a href="https://github.com/NVIDIA/TensorRT-LLM/blob/main/cpp/tensorrt_llm/batch_manager/kvCacheManager.cpp">TensorRT-LLM KV cache manager</a> · <a href="https://arxiv.org/abs/2401.09670">DistServe / disaggregated prefill+decode</a></p>'),'<p class="ill-refs"><strong>More:</strong> <a href="https://github.com/vllm-project/vllm">vLLM</a> · <a href="https://github.com/sgl-project/sglang">SGLang</a> · <a href="https://github.com/NVIDIA/TensorRT-LLM">TensorRT-LLM</a> · <a href="https://arxiv.org/abs/2404.14294">DeepSpeed-FastGen</a> · <a href="https://arxiv.org/abs/2401.09670">DistServe</a> · <a href="https://arxiv.org/abs/2403.02310">Sarathi-Serve</a></p>']},{id:"sim",title:"Simulation: A Shared Prefix, Step by Step",blurb:"Run the model from §11 on a tiny workload. A and B share a prompt prefix; A's first decode copies the shared block, C arrives later, and the physical block pool shows the result. Step through the schedule or press Run.",h:560,prose:['<p class="ill-refs">Frames are precomputed by <a href="https://github.com/sylqiu/sylqiu-site/blob/main/src/content/kv_cache_pseudocode/sim.py"><code>sim.py</code></a>, which runs the implementation in §11; the page only replays the recorded states. <a href="https://github.com/sylqiu/sylqiu-site/tree/main/src/content/kv_cache_pseudocode">source</a></p>']}],zo=C=>{let s=8,w=0,q=0,x=!1,E=0,W=Math.min(2,7),N=null,Q=0,te=!1,le=null;function de(){if(N!==null){window.clearInterval(N),N=null,T(0);return}E=1,W=0,N=window.setInterval(()=>{W<s-1?W+=1:(N!==null&&window.clearInterval(N),N=null),T(0)},700),T(0)}let ee=0,Z=0,ue=null,me=null,ce=0,oe=0,pe=!1,Me=0,K=0,ke=null,H=!1,Ne=!1,J=null,Ge=0,We=null,Ue=0;const D=n=>"url(#arw-"+n+"-"+Ue+")",Ie=document.createElement("div");Ie.className="ill";const Ye=[];Co.forEach((n,c)=>{const r=document.createElement("section");r.className="ill-sec",r.id="ill-"+n.id;const _=document.createElement("div");_.className="ill-sec-head";const v=document.createElement("h2");v.textContent=c+1+" · "+n.title;const k=document.createElement("div");k.className="ill-sec-ctl",_.append(v,k);const d=document.createElement("p");d.className="ill-sec-blurb",d.textContent=n.blurb;const l=document.createElement("div");l.className="ill-fig";const b=u("svg",{viewBox:"0 -"+(n.top||0)+" "+bo+" "+(n.h+(n.top||0)),role:n.id==="pseudocode"?"img":"group","aria-label":n.title}),g=u("defs");g.append(Re("arw-a-"+c,e.accent),Re("arw-t-"+c,e.teal),Re("arw-d-"+c,e.dim),Re("arw-g-"+c,e.ok),Re("arw-w-"+c,e.warn));const p=u("g",{class:"ill-art"});b.append(g,p);const t=$n(b);l.appendChild(b);const h=document.createElement("div");h.className="ill-cards";let a=null;r.append(_,d,l),n.prose&&(a=document.createElement("div"),a.className="ill-prose",a.innerHTML=n.prose.map(f=>f.trim().startsWith("<")?f:"<p>"+f+"</p>").join(""),eo(a),r.appendChild(a)),Ie.appendChild(r),Ye.push({svg:b,art:p,controls:t,cards:h,ctl:k,prose:a})}),C.appendChild(Ie);const un=[{chip:"1 · normalize, project q, k, v"},{chip:"2 · causal self-attention"},{chip:"3 · normalize, MLP, residual"}],O={inY:60,inH:108,opY:196,opH:340,outY:566,outH:128},R=360,ve=22,He=28;function X(n,c,r,_,v,k=r){const d=r*He-6,l=R-d/2;n.appendChild(o(40,c+ve/2+3,v,{size:10,fill:_}));for(let b=0;b<r;b++){const g=b<k;n.appendChild(u("rect",{x:l+b*He,y:c,width:ve,height:ve,rx:5,fill:g?_:"none","fill-opacity":g?.22:0,stroke:g?_:e.line,"stroke-width":1.3})),n.appendChild(o(l+b*He+ve/2,c+ve/2+3.5,String(b),{anchor:"middle",size:8,mono:!0,fill:e.fg,opacity:g?1:.4}))}}function L(n,c,r,_,v,k,d=!0,l){We?.button(c,r,_,v,k,!0,{...l,disabled:!d})}function mn(n){const c=Math.min(W,s-1),r=dn(w,q,c),_=r.length>0?Math.max.apply(null,r):1,v=h=>Math.min(1,h/_),k=O.inY+18,d=O.inY+50,l=O.inY+82,b=O.outY+18,g=O.outY+50,p=O.outY+82;un.forEach((h,a)=>{const f=20+a*230,i=a===E,y=u("g",{cursor:"pointer",class:"ill-svg-chip",role:"tab","aria-selected":i?"true":"false",tabindex:"0"}),A=()=>{N!==null&&(window.clearInterval(N),N=null),E=a,W=Math.min(2,s-1),T(0)};y.addEventListener("pointerdown",z=>{Ge=Date.now(),z.preventDefault(),A()}),y.addEventListener("click",z=>{Date.now()-Ge<700||(z.preventDefault(),A())}),y.addEventListener("keydown",z=>{(z.key==="Enter"||z.key===" ")&&(z.preventDefault(),A())}),y.appendChild(u("rect",{x:f,y:16,width:220,height:34,rx:8,fill:i?e.accent:e.panel,"fill-opacity":i?.18:.5,stroke:i?e.accent:e.line,"stroke-width":i?1.6:1})),y.appendChild(o(f+12,38,h.chip,{size:11,fill:i?e.fg:e.dim,weight:i?700:400})),n.appendChild(y)});const t=(h,a,f,i)=>{n.appendChild(u("rect",{x:20,y:h,width:680,height:a,rx:10,fill:e.panel,"fill-opacity":.5,stroke:e.line})),n.appendChild(o(32,h+19,f,{size:10,weight:600,fill:i}))};if(t(O.inY,O.inH,"input",e.dim),t(O.opY,O.opH,"step "+(E+1)+" of 3",e.accent),t(O.outY,O.outH,"output",e.dim),n.appendChild(o(688,O.outY+19,w+"."+q,{anchor:"end",size:9.5})),j(n,R,O.inY+O.inH+4,R,O.opY-4,e.dim,D("d")),j(n,R,O.opY+O.opH+4,R,O.outY-4,e.dim,D("d")),E===0&&(X(n,d,s,e.fg,"h_[t]"),n.appendChild(u("rect",{x:210,y:230,width:300,height:32,rx:7,fill:e.panel2,stroke:e.line})),n.appendChild(o(224,251,"RMSNorm",{size:11,fill:e.fg})),j(n,R,266,R,300,e.dim,D("d")),[{label:ye`q_t = W_Q h_t`,color:e.accent},{label:ye`k_t = W_K h_t`,color:e.purple},{label:ye`v_t = W_V h_t`,color:e.teal}].forEach((a,f)=>{const i=40+f*220;n.appendChild(u("rect",{x:i,y:310,width:200,height:62,rx:8,fill:e.panel2,stroke:a.color})),je(n,i+24,340,a.label,{size:11,color:a.color}),n.appendChild(o(i+24,360,"per position",{size:9.5}))}),X(n,b,s,e.accent,"q_[t]"),X(n,g,s,e.purple,"k_[t]"),X(n,p,s,e.teal,"v_[t]")),E===1){X(n,k,s,e.accent,"q_[t]"),X(n,d,s,e.purple,"k_[t]"),X(n,l,s,e.teal,"v_[t]");const h=30,a=34,f=s*a-4,i=R-f/2,y=m=>i+m*a+h/2,A=280,z=336;if(n.appendChild(o(40,A+15,"k_[t]",{anchor:"start",size:9.5,fill:e.purple})),n.appendChild(o(106,215,"one step per token: dot the keys, mix the values",{size:10,fill:e.teal,weight:600})),L(n,500,206,190,N!==null?"❚❚ Pause":"▶ Animate attention",de),c<s-1){const m=s-c-1,S=i+(c+1)*a-4,P=m*a+4;n.appendChild(u("rect",{x:S,y:244,width:P,height:122,rx:6,fill:e.panel2,"fill-opacity":.3,stroke:e.warn,"stroke-dasharray":"4 3"})),m>=3?n.appendChild(o(S+P-6,358,"blocked · p > t",{anchor:"end",size:9.5,fill:e.warn})):m===2?n.appendChild(o(S+P/2,358,"blocked · p > t",{anchor:"middle",size:8.2,fill:e.warn})):n.appendChild(o(S+P/2,358,"blocked",{anchor:"middle",size:8,fill:e.warn}))}for(let m=0;m<s;m++){const S=m<=c,P=m===c;n.appendChild(u("rect",{x:i+m*a,y:244,width:h,height:24,rx:6,fill:P?e.accent:e.panel,"fill-opacity":P?.2:1,stroke:P?e.accent:e.line,opacity:S?1:.45})),n.appendChild(o(y(m),260,se[m],{anchor:"middle",size:8.5,mono:!0,fill:S?e.fg:e.dim})),n.appendChild(u("rect",{x:y(m)-11,y:A,width:22,height:22,rx:5,fill:e.purple,"fill-opacity":S?.28:.08,stroke:e.purple,opacity:S?1:.4})),n.appendChild(o(y(m),A+15,String(m),{anchor:"middle",size:8,mono:!0,fill:e.fg,opacity:S?1:.45}))}for(let m=0;m<=c;m++){const S=v(r[m]);n.appendChild(u("line",{x1:y(c),y1:z,x2:y(m),y2:A+22,stroke:e.accent,"stroke-width":.8+4.5*S,opacity:.45+.55*S}))}n.appendChild(u("rect",{x:y(c)-13,y:z,width:26,height:26,rx:6,fill:e.accent,"fill-opacity":.3,stroke:e.fg})),n.appendChild(o(y(c),z+17,String(c),{anchor:"middle",size:8,mono:!0,fill:e.fg})),n.appendChild(o(y(c)-18,z+17,"q_t",{anchor:"end",size:9.5,fill:e.accent}));const B=250,M=306,Y=392,be=O.opY+O.opH-12-Y,_e=Math.min(16,Math.floor(be/Math.max(1,s))),fe=Math.max(8,Math.min(12,_e-3));n.appendChild(o(32,Y+12,"Causal: token "+c+" reads 0 … "+c+".",{size:10.5,fill:e.fg})),je(n,B,Y-10,ye`a_{t,p}`,{size:9.5,color:e.warn}),n.appendChild(o(M,Y-10,"v_[t]",{size:9.5,fill:e.teal}));for(let m=0;m<s;m++){const S=m<=c,P=S?v(r[m]):0,F=Y+m*_e;n.appendChild(u("rect",{x:B,y:F,width:S?6+34*P:2,height:fe,rx:2,fill:e.warn,"fill-opacity":S?.8:.15})),n.appendChild(u("rect",{x:M,y:F,width:16,height:fe,rx:3,fill:e.teal,"fill-opacity":S?.2+.65*P:.06,stroke:e.teal,"stroke-width":1,opacity:S?1:.3})),n.appendChild(o(M+8,F+fe*.78,String(m),{anchor:"middle",size:Math.min(7.5,fe-1.5),mono:!0,fill:e.fg,opacity:S?1:.4}))}je(n,384,Y+34,ye`o_t = Σ_p a_{t,p} v_p`,{size:11.5,color:e.teal}),n.appendChild(o(384,Y+56,"step "+(c+1)+" of "+s,{size:10,fill:e.dim})),X(n,g,s,e.ok,"o_[t]",c+1)}if(E===2){X(n,d,s,e.ok,"o_[t]"),n.appendChild(u("rect",{x:210,y:230,width:300,height:30,rx:7,fill:e.panel2,stroke:e.line})),n.appendChild(o(224,250,"RMSNorm",{size:11,fill:e.fg})),j(n,R,262,R,292,e.dim,D("d"));const h=[{y:292,x:40,w:640,label:"up-projection"},{y:336,x:200,w:320,label:"bottleneck"},{y:380,x:40,w:640,label:"down-projection"}];for(const a of h)n.appendChild(u("rect",{x:a.x,y:a.y,width:a.w,height:30,rx:7,fill:e.panel2,stroke:e.purple})),n.appendChild(o(a.x+12,a.y+19,a.label,{size:10}));n.appendChild(u("path",{d:"M 40 180 L 34 180 L 34 512 L "+(R-26)+" 512",fill:"none",stroke:e.ok,"stroke-width":1.4,"stroke-dasharray":"5 4","marker-end":D("g")})),n.appendChild(o(44,192,"residual · the step input, unchanged",{size:9.5,fill:e.ok})),j(n,R,414,R,502,e.purple,D("d")),n.appendChild(u("circle",{cx:R,cy:512,r:9,fill:e.panel2,stroke:e.ok,"stroke-width":1.4})),n.appendChild(o(R,516,"+",{anchor:"middle",size:13,fill:e.ok,weight:700})),n.appendChild(o(R+18,516,"residual",{size:9.5,fill:e.ok})),X(n,g,s,e.fg,"h_[t]")}}function kn(n){const r=_o,_=20,v=34,k=30;for(let i=0;i<xe;i++){const y=_+i*r;i<s?(n.appendChild(u("rect",{x:y,y:v,width:50,height:k,rx:7,fill:i===s-1?e.accent:e.panel,"fill-opacity":i===s-1?.18:1,stroke:i===s-1?e.accent:e.line})),n.appendChild(o(y+50/2,v+20,se[i],{anchor:"middle",size:9.5,mono:!0,fill:i===s-1?e.fg:e.dim}))):i===s&&(n.appendChild(u("rect",{x:y,y:v,width:50,height:k,rx:7,fill:"none",stroke:e.accent,"stroke-width":1.2,"stroke-dasharray":"4 3"})),n.appendChild(o(y+50/2,v+20,"?",{anchor:"middle",size:13,fill:e.accent,weight:600})))}n.appendChild(o(_,v-10,"input so far · the model predicts position "+s,{size:10}));const d=360,l=88;n.appendChild(u("rect",{x:240,y:l,width:240,height:44,rx:9,fill:e.panel,stroke:e.line})),n.appendChild(o(360,l+19,"transformer · "+po+" layers here",{anchor:"middle",size:11,fill:e.fg})),n.appendChild(o(360,l+34,"attention + MLP at every position",{anchor:"middle",size:9.5})),j(n,d,v+k+6,d,l-6,e.dim,D("d")),j(n,d,l+44+6,d,168,e.dim,D("d"));const b=cn(s),g=322,p=118,t=40,h=56,a=20;je(n,a,190,ye`p(x_{n+1} | x_{≤n})`,{size:12}),n.appendChild(o(170,190,"· one probability per vocabulary entry",{size:10.5}));let f=0;if(b.forEach((i,y)=>{i>b[f]&&(f=y)}),b.forEach((i,y)=>{const A=a+y*h,z=Math.max(2,i*p),B=g-z,M=y===f;n.appendChild(u("rect",{x:A,y:200,width:t,height:p,rx:3,fill:e.panel2,opacity:.45})),n.appendChild(u("rect",{x:A,y:B,width:t,height:z,rx:3,fill:M?e.accent:e.teal,opacity:M?x?1:.9:.45}));const Y=u("text",{x:A+t/2,y:g+12,fill:M?e.fg:e.dim,"font-size":9.5,"text-anchor":"end",transform:"rotate(-52 "+(A+t/2)+" "+(g+12)+")","font-family":"ui-monospace, SFMono-Regular, Menlo, monospace"});Y.textContent=se[y],n.appendChild(Y),n.appendChild(o(A+t/2,B-5,i.toFixed(2),{anchor:"middle",size:9,mono:!0,fill:M?e.accent:e.dim})),M&&n.appendChild(o(A+t/2,B+15,"sampled",{anchor:"middle",size:8.2,fill:"#0b1220",weight:700}))}),n.appendChild(u("line",{x1:a-4,y1:g,x2:a+xe*h-8,y2:g,stroke:e.line})),s<xe){const i=a+f*h+t-4,y=_+s*r+50+5,A=v+k/2,z=706,B=370,M=6,Y="M "+i+" "+(g+2)+" L "+i+" "+(B-M)+" Q "+i+" "+B+" "+(i+M)+" "+B+" L "+(z-M)+" "+B+" Q "+z+" "+B+" "+z+" "+(B-M)+" L "+z+" "+(A+M)+" Q "+z+" "+A+" "+(z-M)+" "+A+" L "+y+" "+A;n.appendChild(u("path",{d:Y,fill:"none",stroke:e.ok,"stroke-width":1.2,"stroke-dasharray":"4 3","marker-end":D("g")}))}L(n,20,-36,190,x?"sampling…":s>=xe?"↺ Restart the loop":"▶ Sample next token",Qn,!x),L(n,232,-36,96,"↺ Reset",()=>{J!==null&&(window.clearTimeout(J),J=null),s=Ee,x=!1,Fe()})}function gn(n){const c=ee,r=c>=1,_=c>=2,v=c>=3,k=(i,y,A,z)=>{n.appendChild(u("rect",{x:20,y:i,width:680,height:y,rx:10,fill:e.panel,"fill-opacity":.5,stroke:e.line})),n.appendChild(o(32,i+19,A,{size:10,weight:600,fill:z}))};k(20,106,"input",e.dim),k(154,316,"Forward the whole prompt at once",e.accent),k(498,114,"output",e.dim),j(n,R,130,R,150,e.dim,D("d")),j(n,R,474,R,494,e.dim,D("d")),L(n,20,-36,150,ue!==null?"❚❚ Pause":"▶ Prefill",Xn),L(n,180,-36,96,"↺ Reset",Gn),X(n,36,s,e.accent,"q_[t]",_?s:0),X(n,68,s,e.purple,"k_[t]",r?s:0),X(n,100,s,e.teal,"v_[t]",r?s:0);const d=30,l=34,b=s*l-4,g=R-b/2,p=i=>g+i*l+d/2,t=196,h=236,a=296,f=356;n.appendChild(o(40,h+15,"k_[t]",{size:10,fill:e.purple})),n.appendChild(o(40,a+15,"q_[t]",{size:10,fill:e.accent})),n.appendChild(o(40,f+15,"v_[t]",{size:10,fill:e.teal}));for(let i=0;i<s;i++)n.appendChild(u("rect",{x:g+i*l,y:t,width:d,height:24,rx:6,fill:e.panel,stroke:e.line})),n.appendChild(o(p(i),t+16,se[i],{anchor:"middle",size:8.5,mono:!0,fill:e.fg})),n.appendChild(u("rect",{x:p(i)-11,y:h,width:22,height:22,rx:5,fill:e.purple,"fill-opacity":r?.28:.06,stroke:r?e.purple:e.line})),n.appendChild(o(p(i),h+15,String(i),{anchor:"middle",size:8,mono:!0,fill:e.fg,opacity:r?1:.35})),n.appendChild(u("rect",{x:p(i)-11,y:a,width:22,height:22,rx:5,fill:e.accent,"fill-opacity":_?.3:.06,stroke:_?e.accent:e.line})),n.appendChild(o(p(i),a+15,String(i),{anchor:"middle",size:8,mono:!0,fill:e.fg,opacity:_?1:.35})),n.appendChild(u("rect",{x:p(i)-11,y:f,width:22,height:22,rx:5,fill:e.teal,"fill-opacity":r?.28:.06,stroke:r?e.teal:e.line})),n.appendChild(o(p(i),f+15,String(i),{anchor:"middle",size:8,mono:!0,fill:e.fg,opacity:r?1:.35}));if(n.appendChild(o(40,t+16,"tokens",{size:10,fill:e.dim})),_){for(let i=0;i<s;i++)for(let y=0;y<=i;y++)n.appendChild(u("line",{x1:p(i),y1:a,x2:p(y),y2:h+22,stroke:e.accent,"stroke-width":.8,opacity:.28}));n.appendChild(o(32,424,"every query reads its keys in the same pass · position t reads p ≤ t",{size:10.5,fill:e.fg}))}n.appendChild(o(32,448,r?"k and v written once, for every position":"nothing written yet",{size:10.5,fill:r?e.teal:e.dim})),X(n,542,s,e.ok,"o_[t]",v?s:0)}function wn(n){const c=Math.min(Z,ze),r=s+c,_=dn(w,q,r),v=_.length>0?Math.max.apply(null,_):1,k=m=>Math.min(1,m/v),d=m=>{if(m<s)return se[m];const S=cn(m);let P=0;return S.forEach((F,Te)=>{F>S[P]&&(P=Te)}),se[P]},l=(m,S,P,F)=>{n.appendChild(u("rect",{x:20,y:m,width:680,height:S,rx:10,fill:e.panel,"fill-opacity":.5,stroke:e.line})),n.appendChild(o(32,m+19,P,{size:10,weight:600,fill:F}))};l(20,106,"input",e.dim),l(154,316,"decode one token per step",e.teal),l(498,114,"output",e.dim),j(n,R,130,R,150,e.dim,D("d")),j(n,R,474,R,494,e.dim,D("d")),L(n,20,-36,150,me!==null?"❚❚ Pause":"▶ Decode",Un),L(n,180,-36,96,"Step ▸",Zn,c<ze),L(n,286,-36,96,"↺ Reset",Jn);const b=18,g=20,p=(r+1)*g-2,t=R-p/2,h=(m,S,P)=>{n.appendChild(o(40,m+13,P,{size:10,fill:S}));for(let F=0;F<=r;F++){const Te=F<s,Be=F===r;n.appendChild(u("rect",{x:t+F*g,y:m,width:b,height:b,rx:4,fill:Be?"none":S,"fill-opacity":Te?.22:.38,stroke:S,"stroke-dasharray":Be?"3 2":"",opacity:Be?1:Te?.8:1})),n.appendChild(o(t+F*g+b/2,m+13,String(F),{anchor:"middle",size:7.5,mono:!0,fill:e.fg,opacity:Be?1:Te?.75:1}))}};h(46,e.purple,"k_[t]"),h(74,e.teal,"v_[t]"),n.appendChild(u("rect",{x:t+r*g,y:98,width:b,height:b,rx:4,fill:e.accent,"fill-opacity":.34,stroke:e.accent})),n.appendChild(o(t+r*g+b/2,111,String(r),{anchor:"middle",size:8,mono:!0,fill:e.fg})),n.appendChild(o(40,111,"q_"+r+" · the only new vector",{size:10,fill:e.accent}));const a=r+1,f=26,i=30,y=a*i-4,A=R-y/2,z=m=>A+m*i+f/2,B=196,M=240,Y=300,be=360;for(let m=0;m<=r;m++){const S=m<s,P=m===r;n.appendChild(u("rect",{x:A+m*i,y:B,width:f,height:24,rx:6,fill:P?e.teal:e.panel,"fill-opacity":P?.2:1,stroke:P?e.teal:e.line})),n.appendChild(o(z(m),B+16,d(m),{anchor:"middle",size:7.2,mono:!0,fill:P?e.fg:e.dim})),n.appendChild(u("rect",{x:z(m)-10,y:M,width:20,height:20,rx:5,fill:e.purple,"fill-opacity":P?.4:S?.22:.34,stroke:e.purple,opacity:P?1:S?.8:1})),n.appendChild(o(z(m),M+14,String(m),{anchor:"middle",size:7.5,mono:!0,fill:e.fg,opacity:P?1:S?.75:1})),n.appendChild(u("rect",{x:z(m)-10,y:be,width:20,height:20,rx:5,fill:e.teal,"fill-opacity":P?.4:S?.22:.34,stroke:e.teal,opacity:P?1:S?.8:1})),n.appendChild(o(z(m),be+14,String(m),{anchor:"middle",size:7.5,mono:!0,fill:e.fg,opacity:P?1:S?.75:1})),m===s-1&&n.appendChild(u("line",{x1:z(m)+i/2,y1:B-6,x2:z(m)+i/2,y2:be+26,stroke:e.dim,"stroke-dasharray":"3 3",opacity:.6}))}n.appendChild(o(40,B+16,"tokens",{size:10,fill:e.dim})),n.appendChild(o(40,M+14,"k_[t]",{size:10,fill:e.purple})),n.appendChild(o(40,be+14,"v_[t]",{size:10,fill:e.teal})),n.appendChild(u("rect",{x:z(r)-12,y:Y,width:24,height:24,rx:6,fill:e.accent,"fill-opacity":.34,stroke:e.fg})),n.appendChild(o(z(r),Y+16,String(r),{anchor:"middle",size:8,mono:!0,fill:e.fg}));for(let m=0;m<=r;m++){const S=k(_[m]);n.appendChild(u("line",{x1:z(r),y1:Y,x2:z(m),y2:M+20,stroke:e.accent,"stroke-width":.8+4.5*S,opacity:.45+.55*S}))}n.appendChild(o(40,Y+16,"q_"+r,{size:10,fill:e.accent})),n.appendChild(o(32,424,"everything left of the dashed line came from prefill KV cache",{size:10.5,fill:e.fg})),n.appendChild(o(32,448,"each step appends one more KV cache",{size:10.5,fill:e.teal}));const _e=Math.min(34,Math.floor(580/a)),fe=Math.max(82,R-(a*_e-4)/2);n.appendChild(o(40,553,"o_[t]",{size:10,fill:e.ok}));for(let m=0;m<=r;m++){const S=m===r,P=m<s;n.appendChild(u("rect",{x:fe+m*_e,y:542,width:22,height:22,rx:5,fill:S?e.ok:"none","fill-opacity":S?.42:0,stroke:e.ok,opacity:S?1:P?.5:.75})),n.appendChild(o(fe+m*_e+11,557,String(m),{anchor:"middle",size:8,mono:!0,fill:e.fg,opacity:S?1:P?.5:.75}))}n.appendChild(o(R,604,"the prompt outputs came from prefill · one new output per step",{anchor:"middle",size:9.5,fill:e.dim}))}const $=16,Ke=48,ae=[{name:"A",len:8,color:e.accent},{name:"B",len:3,color:e.teal},{name:"C",len:11,color:e.purple}],Ze={name:"D",color:e.ok};function bn(n){const c=Math.min(ce,ae.length),r=ce>ae.length,_=c*$,v=ae.slice(0,c).reduce((f,i)=>f+i.len,0),k=_-v,d=Ke-_;L(n,20,-36,190,"▶ Admit next request",Ln,ce<4),L(n,220,-36,96,"↺ Reset",Mn),n.appendChild(o(20,14,"one contiguous buffer per request · each buffer reserves max_len = "+$+" slots",{size:10.5,fill:e.fg}));const l=24,b=12,g=13,p=58,t=34;for(let f=0;f<Ke;f++){const i=Math.floor(f/$),y=f%$,A=ae[i],z=i<c,B=z&&y<A.len;z?(n.appendChild(u("rect",{x:l+f*g,y:p,width:b,height:t,rx:3,fill:B?A.color:"none","fill-opacity":B?.36:0,stroke:A.color,"stroke-opacity":B?.95:.26,"stroke-dasharray":B?"":"2 2"})),B&&n.appendChild(o(l+f*g+b/2,p+21,String(y),{anchor:"middle",size:7,mono:!0,fill:e.fg}))):n.appendChild(u("rect",{x:l+f*g,y:p,width:b,height:t,rx:3,fill:"none",stroke:e.line,"stroke-dasharray":"2 3",opacity:.55}))}ae.forEach((f,i)=>{if(i>=c)return;const y=l+(i*$+$/2)*g;n.appendChild(o(y,p-7,f.name+" · "+f.len+" / "+$+" used",{anchor:"middle",size:9.5,fill:f.color,weight:600}))}),n.appendChild(o(20,114,"reserved "+_+" / "+Ke+" slots   ·   live "+v+"   ·   idle-but-reserved "+k+"   ·   free "+d,{size:10.5,fill:e.fg}));const h=144;n.appendChild(u("rect",{x:20,y:h,width:680,height:88,rx:10,fill:e.panel,"fill-opacity":.5,stroke:r?e.bad:e.line,"stroke-dasharray":r?"":"4 4"})),n.appendChild(o(32,h+22,Ze.name+" · 6-token request",{size:11,weight:600,fill:Ze.color})),n.appendChild(o(32,h+40,"asks for one contiguous region of "+$+" slots",{size:10,fill:e.dim}));for(let f=0;f<$;f++)n.appendChild(u("rect",{x:470+f*14,y:h+28,width:13,height:26,rx:3,fill:r?e.bad:e.ok,"fill-opacity":.1,stroke:r?e.bad:e.ok,"stroke-opacity":.55,"stroke-dasharray":"3 2"}));const a=r?"✕ rejected · "+k+" slots are idle, but no "+$+"-slot contiguous run is free":ce>=ae.length?"waiting · every buffer is reserved, although "+k+" slots inside them are empty":"waiting in the queue";n.appendChild(o(32,h+66,a,{size:10.5,fill:r?e.bad:e.warn})),c===ae.length?(n.appendChild(o(20,258,"Only "+v+" of the "+Ke+" reserved slots hold K or V. The rest is fragmentation:",{size:10.5,fill:e.fg})),n.appendChild(o(20,276,"reserved tails inside each buffer, plus buffer-wide gaps that cannot be merged for a new request.",{size:10,fill:e.dim}))):(n.appendChild(o(20,258,"Each admitted request takes a fixed "+$+"-slot region, whether or not it ever reaches that length.",{size:10.5,fill:e.fg})),n.appendChild(o(20,276,"The tail of the region is reserved up front and stays empty until the sequence grows into it.",{size:10,fill:e.dim})))}const Ae=4,Je=12;function _n(){const n=[{name:"A",color:e.accent,len:8+oe,map:[5,1,10]},{name:"B",color:e.teal,len:3+oe,map:[8,4]},{name:"C",color:e.purple,len:11+oe,map:[0,7,2,3]}];return pe?n.push({name:"D",color:e.ok,len:6+Math.max(0,oe-Me),map:[6,9,11]}):n.push({name:"D",color:e.ok,len:0,map:[],queued:!0}),n.map(c=>({...c,map:c.map.slice(0,Math.ceil(c.len/Ae))}))}function yn(n){L(n,20,-36,180,"▶ Decode iteration",Nn,oe<3),L(n,210,-36,130,pe?"D admitted":"＋ Admit D",Kn,!pe),L(n,350,-36,96,"↺ Reset",Dn),n.appendChild(o(20,12,"logical sequence · 4-token blocks · L0→#5 means logical block 0 lives in physical block 5",{size:10.5,fill:e.fg}));const c=_n();c.forEach((p,t)=>{const h=38+t*44;if(n.appendChild(o(24,h+20,p.name,{size:12,weight:700,fill:p.color})),p.queued){n.appendChild(o(48,h+19,"queued · 6 tokens · will take 2 blocks",{size:10,fill:e.dim}));return}n.appendChild(o(24,h+33,"len "+p.len,{size:8,fill:e.dim})),p.map.forEach((a,f)=>{const i=48+f*84;n.appendChild(o(i+2,h-3,"L"+f+"→#"+a,{size:8.5,mono:!0,fill:p.color}));for(let y=0;y<4;y++){const A=f*4+y,z=A<p.len,B=A===p.len-1;n.appendChild(u("rect",{x:i+y*16,y:h,width:15,height:30,rx:4,fill:z?p.color:"none","fill-opacity":z?B?.6:.3:0,stroke:z?B?e.fg:p.color:e.line,"stroke-dasharray":z?"":"2 2","stroke-opacity":z?.95:.7})),n.appendChild(o(i+y*16+7.5,h+19,z?String(A):"·",{anchor:"middle",size:7.5,mono:!0,fill:e.fg,opacity:z?1:.35}))}})});const r=c.reduce((p,t)=>p+t.map.length,0),_=c.reduce((p,t)=>p+t.len,0),v=r*Ae-_,k=430,d=18;n.appendChild(u("rect",{x:k,y:d,width:270,height:174,rx:10,fill:e.panel,"fill-opacity":.5,stroke:e.line})),n.appendChild(o(k+12,d+21,"block table",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(k+12,d+42,"one array per sequence,",{size:9.5,fill:e.dim})),n.appendChild(o(k+12,d+58,"logical block → physical block",{size:9.5,fill:e.dim})),n.appendChild(o(k+12,d+84,"blocks need not be adjacent",{size:9.5,fill:e.fg})),n.appendChild(o(k+12,d+112,"now   "+r+" blocks · "+r*Ae+" slots",{size:10,mono:!0,fill:e.teal})),n.appendChild(o(k+12,d+130,"waste "+v+" slots · "+Math.round(_/Math.max(1,r*Ae)*100)+"% full",{size:10,mono:!0,fill:e.fg})),n.appendChild(o(k+12,d+154,"vs "+ae.length*$+" slots reserved",{size:9.5,fill:e.dim})),n.appendChild(o(20,232,"physical block pool · "+Je+" blocks × "+Ae+" slots",{size:10.5,fill:e.fg}));const l=131,b=68,g=10;for(let p=0;p<Je;p++){const t=p%6,h=Math.floor(p/6),a=l+t*(b+g),f=250+h*60,i=c.find(A=>!A.queued&&A.map.indexOf(p)>=0);if(n.appendChild(o(a+2,f-5,"#"+p,{size:8,mono:!0,fill:i?i.color:e.dim})),n.appendChild(u("rect",{x:a,y:f,width:b,height:38,rx:7,fill:i?i.color:"none","fill-opacity":i?.07:0,stroke:i?i.color:e.line,"stroke-dasharray":i?"":"3 3","stroke-opacity":i?.6:.8})),!i){n.appendChild(o(a+b/2,f+23,"free",{anchor:"middle",size:9,fill:e.dim}));continue}const y=i.map.indexOf(p);for(let A=0;A<4;A++){const z=y*4+A,B=z<i.len,M=z===i.len-1;n.appendChild(u("rect",{x:a+3+A*16,y:f+4,width:15,height:30,rx:3,fill:B?i.color:"none","fill-opacity":B?M?.65:.32:0,stroke:B?M?e.fg:i.color:e.line,"stroke-dasharray":B?"":"2 2","stroke-opacity":B?.9:.55})),n.appendChild(o(a+3+A*16+7.5,f+23,B?String(z):"·",{anchor:"middle",size:7,mono:!0,fill:e.fg,opacity:B?1:.3}))}}n.appendChild(o(20,386,"Blocks need not be adjacent; the last block of a sequence may be only partly filled.",{size:10,fill:e.dim})),n.appendChild(o(20,404,"Real systems also share blocks across requests, with reference counts and copy-on-write on divergence.",{size:10,fill:e.dim}))}const ie=8,$e=[{name:"A",color:e.accent,p:1,d0:2,d1:4},{name:"B",color:e.teal,p:1,d0:2,d1:7},{name:"C",color:e.purple,p:1,d0:2,d1:8},{name:"D",color:e.ok,p:5,d0:6,d1:8}];function Cn(n){return n<=0?[]:$e.filter(c=>n>=c.p&&n<=c.d1)}function xn(n){L(n,20,-36,150,ke!==null?"❚❚ Pause":K>=ie?"↺ Replay":"▶ Run",Vn,!0),L(n,180,-36,96,"Step ▸",On,K<ie),L(n,286,-36,96,"↺ Reset",jn),n.appendChild(o(20,12,"iteration-level schedule · one column per forward pass",{size:10.5,fill:e.fg})),n.appendChild(o(700,12,"P = prefill · D = decode · queue = waiting",{anchor:"end",size:9.5,fill:e.dim}));const c=100,r=72,_=60,v=l=>c+(l-.5)*r,k=l=>58+l*34;for(let l=1;l<=ie;l++)n.appendChild(o(v(l),46,String(l),{anchor:"middle",size:9.5,mono:!0,fill:l===K?e.fg:e.dim,weight:l===K?700:400}));K>0&&n.appendChild(u("rect",{x:v(K)-_/2-5,y:34,width:_+10,height:274,rx:8,fill:e.accent,"fill-opacity":.05,stroke:e.accent,"stroke-opacity":.25})),$e.forEach((l,b)=>{const g=k(b);n.appendChild(o(24,g+18,l.name,{size:11,weight:700,fill:l.color}));for(let p=1;p<=ie;p++){const t=p===l.p,h=p>=l.d0&&p<=l.d1,a=p<l.p,f=p>l.d1&&!a,i=p===K,A=K>0&&p<=K?1:.22,z=t?"P":h?"D":a?"queue":"done",B=t?e.accent:h?l.color:e.dim;n.appendChild(u("rect",{x:v(p)-_/2,y:g,width:_,height:26,rx:6,fill:a||f?"none":B,"fill-opacity":a||f?0:i?.34:.2,stroke:a||f?e.line:B,"stroke-opacity":a||f?.7:i?1:.8,"stroke-dasharray":a||f?"3 3":"",opacity:A})),n.appendChild(o(v(p),g+17,z,{anchor:"middle",size:a?7.5:9,mono:!0,fill:t||h?e.fg:e.dim,opacity:A,weight:i?700:400}))}}),n.appendChild(o(24,218,"batch size",{size:9.5,fill:e.dim}));const d=280;for(let l=1;l<=ie;l++){const b=Cn(l).length,g=b/3*36,p=l===K;n.appendChild(u("rect",{x:v(l)-16,y:d-g,width:32,height:g,rx:3,fill:e.accent,"fill-opacity":K>0&&l<=K?p?.8:.35:.12})),n.appendChild(o(v(l),d+12,String(b),{anchor:"middle",size:8.5,mono:!0,fill:p?e.fg:e.dim}))}n.appendChild(u("line",{x1:c,y1:d,x2:c+ie*r,y2:d,stroke:e.line})),n.appendChild(o(20,320,"A finishes after iteration 4, so its blocks return to the pool; D prefills in iteration 5.",{size:10.5,fill:e.fg})),n.appendChild(o(20,338,"The batch never drains between requests: finished sequences leave and queued ones join at iteration boundaries.",{size:10,fill:e.dim}))}const he=10,De=14;let G=he,U=he,V=null;function en(n,c){const _=[0,1,V===c?c==="A"?7:8:2];return n>12&&_.push(c==="A"?9:10),_}function nn(n){if(n===0)return{color:e.ok,refs:2,start:0,end:4};if(n===1)return{color:e.ok,refs:2,start:4,end:8};if(n===2){const c=V===null?e.ok:V==="A"?e.teal:e.accent,r=V===null?Math.min(G,U):V==="A"?U:G;return{color:c,refs:V===null?2:1,start:8,end:r}}return n===7?V==="A"?{color:e.accent,refs:1,start:8,end:G,cow:!0}:null:n===8?V==="B"?{color:e.teal,refs:1,start:8,end:U,cow:!0}:null:n===9?G>12?{color:e.accent,refs:1,start:12,end:G}:null:n===10&&U>12?{color:e.teal,refs:1,start:12,end:U}:null}function zn(n){L(n,20,-36,118,"Append A ▸",()=>on("A"),G<De),L(n,148,-36,118,"Append B ▸",()=>on("B"),U<De),L(n,276,-36,96,"↺ Reset",Wn),n.appendChild(o(20,12,"two requests share a "+he+"-token system prompt · a block is shared until someone writes to it",{size:10.5,fill:e.fg})),[{name:"A",color:e.accent,len:G,map:en(G,"A")},{name:"B",color:e.teal,len:U,map:en(U,"B")}].forEach((d,l)=>{const b=42+l*42;n.appendChild(o(24,b+18,d.name,{size:12,weight:700,fill:d.color})),n.appendChild(o(24,b+31,"len "+d.len,{size:8,fill:e.dim})),d.map.forEach((g,p)=>{const t=64+p*90,h=nn(g),a=h?h.color:e.dim;n.appendChild(o(t+2,b-4,"L"+p+"→#"+g,{size:8.5,mono:!0,fill:a})),n.appendChild(u("rect",{x:t,y:b,width:82,height:26,rx:6,fill:a,"fill-opacity":.12,stroke:a,"stroke-opacity":.8})),n.appendChild(o(t+41,b+17,"#"+g,{anchor:"middle",size:10,mono:!0,fill:e.fg})),h&&h.refs>1&&n.appendChild(o(t+76,b+10,"×"+h.refs,{anchor:"end",size:8,mono:!0,fill:e.ok}))})}),n.appendChild(u("rect",{x:455,y:24,width:245,height:118,rx:10,fill:e.panel,"fill-opacity":.5,stroke:e.line})),n.appendChild(o(467,45,"reference counts",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(467,64,"shared block = ×2",{size:9.5,fill:e.ok})),n.appendChild(o(467,82,"a write to a shared block",{size:9.5,fill:e.dim})),n.appendChild(o(467,98,"copies it before writing",{size:9.5,fill:e.dim})),n.appendChild(o(467,116,"only the writer's table changes",{size:9.5,fill:e.dim})),n.appendChild(o(467,134,"block #2: ×"+(V===null?2:1),{size:10,mono:!0,fill:V===null?e.ok:e.warn}));const r=V===null?"Both tables point at block #2 for tokens 8–9. Either request can fork it; neither can write in place.":V==="A"?"A copied #2 → #7 before writing; B still reads #2. Refcount on #2 is now 1.":"B copied #2 → #8 before writing; A still reads #2. Refcount on #2 is now 1.";n.appendChild(o(20,152,r,{size:10,fill:V===null?e.warn:e.ok})),n.appendChild(o(20,174,"physical pool · blocks with reference counts",{size:10.5,fill:e.fg}));const _=131,v=68,k=10;for(let d=0;d<12;d++){const l=d%6,b=Math.floor(d/6),g=_+l*(v+k),p=194+b*60,t=nn(d),h="#"+d+(t?" ×"+t.refs:"")+(t&&t.cow?" · COW":"");if(n.appendChild(o(g+2,p-5,h,{size:8,mono:!0,fill:t?t.color:e.dim})),n.appendChild(u("rect",{x:g,y:p,width:v,height:38,rx:7,fill:t?t.color:"none","fill-opacity":t?.07:0,stroke:t?t.color:e.line,"stroke-dasharray":t?"":"3 3","stroke-opacity":t?.6:.8})),!t){n.appendChild(o(g+v/2,p+23,"free",{anchor:"middle",size:9,fill:e.dim}));continue}for(let a=0;a<4;a++){const f=t.start+a,i=f<t.end,y=i&&f===t.end-1&&t.end%4!==0;n.appendChild(u("rect",{x:g+3+a*16,y:p+4,width:15,height:30,rx:3,fill:i?t.color:"none","fill-opacity":i?y?.65:.32:0,stroke:i?y?e.fg:t.color:e.line,"stroke-dasharray":i?"":"2 2","stroke-opacity":i?.9:.55})),n.appendChild(o(g+3+a*16+7.5,p+23,i?String(f):"·",{anchor:"middle",size:7,mono:!0,fill:e.fg,opacity:i?1:.3}))}}n.appendChild(o(20,322,"A block is freed only when its reference count reaches zero.",{size:10,fill:e.dim})),n.appendChild(o(20,340,G>12&&U>12?"Private blocks #9/#10 hold the tokens past position 12; the shared prefix still has a refcount of 2.":G>12?"A's #9 holds the token past position 12; B's #10 is still free.":U>12?"B's #10 holds the token past position 12; A's #9 is still free.":"Copy-on-write keeps the shared prefix immutable until a request writes into its partial block.",{size:10,fill:e.dim}))}let I=0;const re=[{id:"R1",matched:0,computed:7,step:1,prompt:"You are a helpful assistant. Answer:"},{id:"R2",matched:5,computed:1,step:2,prompt:"You are a helpful assistant. Summarize:"},{id:"R3",matched:7,computed:2,step:3,prompt:"You are a helpful assistant. Answer: in French:"},{id:"R4",matched:0,computed:3,step:4,prompt:"Translate this sentence:"}],Oe=[{id:"root",label:"root",tokens:0,x:20,y:150,w:48,h:28,parent:null,createdAt:0},{id:"n1",label:"You are a helpful assistant.",tokens:5,x:95,y:150,w:215,h:28,parent:"root",createdAt:1},{id:"n2",label:"Answer:",tokens:2,x:345,y:82,w:82,h:28,parent:"n1",createdAt:1},{id:"n3",label:"Summarize:",tokens:1,x:345,y:200,w:98,h:28,parent:"n1",createdAt:2},{id:"n4",label:"in French:",tokens:2,x:455,y:82,w:96,h:28,parent:"n2",createdAt:3},{id:"n5",label:"Translate this sentence:",tokens:3,x:345,y:260,w:170,h:28,parent:"root",createdAt:4}];function vn(n){return Oe.find(c=>c.id===n)}function An(n){L(n,20,-36,170,I<re.length?"▶ Send "+re[I].id:"✓ All sent",In,I<re.length),L(n,200,-36,96,"↺ Reset",Yn),n.appendChild(o(20,12,"one tree for every prefix · a node holds the cached KV for its token sequence",{size:10.5,fill:e.fg}));const c=t=>t.createdAt<=I;for(const t of Oe){if(!c(t)||t.parent===null)continue;const h=vn(t.parent);if(!c(h))continue;const a=h.x+h.w,f=h.y+h.h/2,i=t.x,y=t.y+t.h/2,A=t.createdAt===I&&I>0?e.warn:e.ok,z=t.id==="n5"?"M "+a+" "+f+" C "+(a+10)+" "+(f+60)+", "+(a+10)+" "+y+", "+i+" "+y:Math.abs(f-y)<1?"M "+a+" "+f+" L "+i+" "+y:"M "+a+" "+f+" C "+(a+40)+" "+f+", "+(i-40)+" "+y+", "+i+" "+y;n.appendChild(u("path",{d:z,fill:"none",stroke:A,"stroke-width":1.3,opacity:.75}))}for(const t of Oe){if(!c(t))continue;const h=t.id==="root",a=!h&&t.createdAt===I&&I>0,f=h?e.dim:a?e.warn:e.ok;n.appendChild(u("rect",{x:t.x,y:t.y,width:t.w,height:t.h,rx:7,fill:f,"fill-opacity":h?.08:a?.2:.1,stroke:f,"stroke-width":a?1.5:1})),n.appendChild(o(t.x+t.w/2,t.y+18,t.label,{anchor:"middle",size:9.5,mono:!0,fill:h?e.dim:e.fg,weight:a?700:400})),h||n.appendChild(o(t.x+t.w/2,t.y+t.h+11,t.tokens+" tok",{anchor:"middle",size:8,fill:f}))}const r=570,_=36;n.appendChild(u("rect",{x:r,y:_,width:130,height:190,rx:10,fill:e.panel,"fill-opacity":.5,stroke:e.line})),n.appendChild(o(r+10,_+20,"requests",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(r+10,_+34,"matched + new",{size:8,fill:e.dim})),re.forEach((t,h)=>{const a=_+58+h*32,f=I>=t.step,i=I===t.step,y=i?e.warn:f?e.ok:e.dim;n.appendChild(o(r+10,a,t.id,{size:10,mono:!0,fill:y,weight:i?700:400})),n.appendChild(o(r+38,a,t.matched+" + "+t.computed,{size:9,mono:!0,fill:y}))});const k=re.filter(t=>t.step<=I).reduce((t,h)=>t+h.matched+h.computed,0),d=Oe.filter(c).reduce((t,h)=>t+h.tokens,0),l=25,b=220,g=430,p=re[Math.min(I===0?0:I-1,re.length-1)];n.appendChild(o(20,306,p.id+" · "+p.prompt,{size:9.5,fill:e.dim})),n.appendChild(o(20,326,"KV computed across the requests so far",{size:10.5,fill:e.fg})),k>0&&n.appendChild(o(650,318,Math.round((1-d/k)*100)+"% less KV",{anchor:"end",size:10.5,weight:700,fill:e.ok})),n.appendChild(o(20,342,"with reuse",{size:9.5,fill:e.ok})),n.appendChild(u("rect",{x:b,y:332,width:Math.max(2,d/l*g),height:12,rx:3,fill:e.ok,"fill-opacity":.7})),n.appendChild(o(b+d/l*g+8,342,d+" tok",{size:9,mono:!0,fill:e.ok})),n.appendChild(o(20,366,"without reuse",{size:9.5,fill:e.dim})),n.appendChild(u("rect",{x:b,y:356,width:Math.max(2,k/l*g),height:12,rx:3,fill:e.dim,"fill-opacity":.35})),n.appendChild(o(b+k/l*g+8,366,k+" tok",{size:9,mono:!0,fill:e.dim})),n.appendChild(o(20,396,"A node is a token sequence with its KV; two requests share a node while their prefixes agree.",{size:10,fill:e.dim})),n.appendChild(o(20,414,"When they diverge the node splits; unused leaves are evicted LRU, while shared ancestors survive.",{size:10,fill:e.dim}))}const Ve=8,ne=3;function qn(n){L(n,20,-36,190,H?"↺ Reset prompt":"▶ Send long prompt",Hn),n.appendChild(o(20,12,H?"a 256-token prompt arrives at iteration "+ne:"steady state · only decode is running",{size:10.5,fill:e.fg}));const c=150,r=62,_=54,v=d=>c+(d-1)*r+4+_/2;for(let d=1;d<=Ve;d++)n.appendChild(o(v(d),26,String(d),{anchor:"middle",size:9,mono:!0,fill:e.dim}));n.appendChild(o(700,26,"iteration (time) →",{anchor:"end",size:8,fill:e.dim}));const k=(d,l,b,g,p=!0,t=!1)=>{const h=c+(d-1)*r+4;n.appendChild(u("rect",{x:h,y:l,width:_,height:24,rx:6,fill:p?g:"none","fill-opacity":p?.18:0,stroke:g,"stroke-opacity":p?.8:.45,"stroke-dasharray":t?"3 2":""})),n.appendChild(o(h+_/2,l+16,b,{anchor:"middle",size:8.5,mono:!0,fill:p?e.fg:e.dim,opacity:p?1:.6}))};n.appendChild(u("rect",{x:12,y:36,width:696,height:136,rx:10,fill:e.panel,"fill-opacity":.42,stroke:e.line})),n.appendChild(o(20,54,"colocated · unchunked",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(20,68,"one pool · prefill and decode share a batch",{size:9,fill:e.dim})),n.appendChild(o(20,96,"A/B/C decode",{size:9.5,fill:e.accent})),n.appendChild(o(20,126,"long prompt",{size:9.5,fill:e.warn}));for(let d=1;d<=Ve;d++){const l=H&&d>=ne&&d<=ne+1;k(d,80,l?"stall":"D",l?e.bad:e.accent,!0,l),H?d<ne?k(d,110,"queue",e.warn,!0,!0):d<=ne+1?k(d,110,"P",e.warn):k(d,110,"D",e.ok):k(d,110,"—",e.line,!1)}n.appendChild(o(20,158,H?"decode stalls for 2 iterations → ITL spike":"all three requests decode every iteration",{size:9.5,fill:H?e.bad:e.dim})),n.appendChild(u("rect",{x:12,y:182,width:696,height:128,rx:10,fill:e.panel,"fill-opacity":.42,stroke:e.line})),n.appendChild(o(20,200,"colocated + chunked prefill",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(20,214,"same pool · prompt split into chunks",{size:9,fill:e.dim})),n.appendChild(o(20,246,"A/B/C decode",{size:9.5,fill:e.accent})),n.appendChild(o(20,276,"long prompt",{size:9.5,fill:e.warn}));for(let d=1;d<=Ve;d++)k(d,230,"D",e.accent),H?d<ne?k(d,260,"queue",e.warn,!0,!0):d<=ne+3?k(d,260,"P",e.warn):k(d,260,"D",e.ok):k(d,260,"—",e.line,!1);n.appendChild(o(20,298,H?"no decode gaps · the new prompt's first token slips to iteration 7":"no long prompt · steady state",{size:9.5,fill:H?e.ok:e.dim})),n.appendChild(u("rect",{x:12,y:320,width:696,height:184,rx:10,fill:e.panel,"fill-opacity":.42,stroke:e.line})),n.appendChild(o(20,340,"disaggregated",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(20,354,"separate pools · KV handoff",{size:9,fill:e.dim})),n.appendChild(o(700,340,"P:D = 1:4 · example",{anchor:"end",size:9,fill:e.dim})),n.appendChild(o(20,392,"prefill P0",{size:9.5,fill:e.warn})),n.appendChild(o(20,422,"decode D0",{size:9.5,fill:e.accent})),n.appendChild(o(20,452,"long prompt",{size:9.5,fill:e.ok}));for(let d=1;d<=Ve;d++)!H||d<ne||d>ne+1?k(d,376,"—",e.line,!1):k(d,376,"P",e.warn),k(d,406,"D",e.accent),H?d<ne?k(d,436,"queue",e.warn,!0,!0):d<=ne+1?k(d,436,"wait",e.dim,!0,!0):k(d,436,"D",e.ok):k(d,436,"—",e.line,!1);H?(n.appendChild(o(20,474,"KV blocks move P0 → D0 before the first decode token",{size:9.5,fill:e.teal})),n.appendChild(o(20,490,"decode keeps running if D has capacity · TTFT pays the handoff",{size:9.5,fill:e.ok}))):n.appendChild(o(20,474,"no long prompt · both deployments are in steady state",{size:9.5,fill:e.dim})),n.appendChild(o(20,524,"Why split",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(20,540,"prefill is compute-bound; decode is memory-bound",{size:9.5,fill:e.dim})),n.appendChild(o(20,556,"size the two pools independently",{size:9.5,fill:e.dim})),n.appendChild(o(20,572,"chunked prefill is the usual baseline",{size:9.5,fill:e.dim})),n.appendChild(o(360,524,"What it costs",{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(360,540,"KV transfer adds to TTFT",{size:9.5,fill:e.dim})),n.appendChild(o(360,556,"P:D imbalance can still queue decode",{size:9.5,fill:e.dim})),n.appendChild(o(360,572,"placement, more queues, more failure modes",{size:9.5,fill:e.dim})),n.appendChild(o(20,598,"Chunked prefill avoids the stall without a second pool; it just delays the new prompt's first token.",{size:9.5,fill:e.dim}))}function Sn(n){const c=(r,_,v,k,d,l)=>{n.appendChild(u("rect",{x:r,y:_,width:v,height:50,rx:8,fill:e.panel,"fill-opacity":.7,stroke:l,"stroke-opacity":.7})),n.appendChild(o(r+12,_+21,k,{size:10.5,weight:700,fill:e.fg})),n.appendChild(o(r+12,_+38,d,{size:8.5,fill:e.dim}))};n.appendChild(o(20,24,"control plane",{size:9.5,weight:700,fill:e.accent})),c(20,40,150,"scheduler","admit · batch · SLO",e.accent),c(190,40,160,"radix cache","prefix match · LRU",e.ok),c(370,40,150,"block manager","alloc · refcount",e.purple),c(540,40,150,"handoff","KV to decode pool",e.teal),j(n,170,65,190,65,e.dim,D("d")),j(n,350,65,370,65,e.dim,D("d")),j(n,520,65,540,65,e.dim,D("d")),n.appendChild(o(20,134,"data plane",{size:9.5,weight:700,fill:e.teal})),c(20,150,150,"attention","gather K/V by table",e.accent),c(190,150,160,"KV pool","physical blocks",e.purple),c(370,150,150,"prefill / decode","one iteration",e.ok),c(540,150,150,"append / evict","write KV · drop LRU",e.teal),j(n,170,175,190,175,e.dim,D("d")),j(n,350,175,370,175,e.dim,D("d")),j(n,520,175,540,175,e.dim,D("d")),n.appendChild(u("line",{x1:95,y1:90,x2:95,y2:150,stroke:e.accent,"stroke-width":1.2,"stroke-dasharray":"3 3","marker-end":D("a")})),n.appendChild(o(105,124,"block table / batch",{size:8.5,fill:e.dim})),j(n,690,220,20,220,e.dim,D("d")),n.appendChild(o(355,236,"next iteration",{anchor:"middle",size:8.5,fill:e.dim}))}function Tn(n){return an[Math.max(0,Math.min(n,Ce))]}function qe(){le!==null&&(window.clearTimeout(le),le=null),te=!1}function Bn(){if(te){qe(),T(11);return}Q>=Ce&&(Q=0),te=!0;const n=()=>{if(te){if(Q>=Ce){te=!1,le=null,T(11);return}Q+=1,T(11),le=window.setTimeout(n,750)}};le=window.setTimeout(n,450),T(11)}function Pn(n){const{blocks:c,seqs:r,log:_}=Tn(Q),v=l=>l==="A"?e.accent:l==="B"?e.ok:e.purple,k=l=>l.owners.length>1?e.warn:l.owners.length===1?v(l.owners[0]):e.dim;n.appendChild(o(20,24,"step "+Q+" / "+Ce,{size:9.5,weight:700,fill:e.dim})),n.appendChild(o(350,24,"physical block pool · refs / fill",{size:9.5,weight:700,fill:e.dim})),r.forEach((l,b)=>{const g=48+b*78,p=v(l.id);n.appendChild(u("rect",{x:20,y:g,width:300,height:68,rx:9,fill:e.panel,"fill-opacity":.65,stroke:p,"stroke-opacity":.7})),n.appendChild(o(34,g+22,"request "+l.id,{size:11,weight:700,fill:p})),n.appendChild(o(286,g+22,l.phase,{anchor:"end",size:9,fill:l.phase==="done"?e.dim:p})),n.appendChild(o(34,g+40,"prompt "+l.promptLen+" · decoded "+l.produced+"/"+l.decodeTotal,{size:9.5,fill:e.dim})),n.appendChild(o(34,g+59,"blocks",{size:8.5,fill:e.dim})),l.table.forEach((t,h)=>{const a=78+h*34,f=k(c[t]);n.appendChild(u("rect",{x:a,y:g+48,width:28,height:16,rx:4,fill:f,"fill-opacity":.2,stroke:f})),n.appendChild(o(a+14,g+60,String(t),{anchor:"middle",size:8.5,mono:!0,fill:e.fg}))})}),r.length===0&&n.appendChild(o(20,80,"no requests yet — press Run or Step",{size:10,fill:e.dim})),c.forEach((l,b)=>{const g=b%4,p=Math.floor(b/4),t=350+g*90,h=48+p*78,a=k(l);n.appendChild(u("rect",{x:t,y:h,width:82,height:68,rx:8,fill:e.panel,"fill-opacity":l.refs?.8:.35,stroke:a,"stroke-opacity":l.refs?.9:.4})),n.appendChild(o(t+8,h+16,"#"+l.id,{size:9.5,weight:700,fill:l.refs?e.fg:e.dim})),n.appendChild(o(t+74,h+16,"refs "+l.refs,{anchor:"end",size:8,fill:e.dim})),n.appendChild(o(t+8,h+34,l.owners.length?l.owners.join("+"):"free",{size:8.5,fill:l.refs?a:e.dim}));for(let f=0;f<4;f++)n.appendChild(u("rect",{x:t+8+f*16,y:h+44,width:13,height:10,rx:2,fill:f<l.fill?a:"none","fill-opacity":.55,stroke:f<l.fill?a:e.line}));n.appendChild(o(t+8,h+64,l.fill+"/4",{size:8,fill:e.dim}))}),n.appendChild(u("rect",{x:350,y:220,width:352,height:260,rx:9,fill:e.panel,"fill-opacity":.45,stroke:e.line})),n.appendChild(o(362,242,"event log",{size:9.5,weight:700,fill:e.dim}));const d=_.slice(-7);d.length===0?n.appendChild(o(362,266,"the schedule starts empty",{size:9.5,fill:e.dim})):d.forEach((l,b)=>{n.appendChild(o(362,266+b*23,String(_.length-d.length+b+1).padStart(2,"0")+" · "+l,{size:9.5,fill:b===d.length-1?e.fg:e.dim}))}),L(n,20,500,86,"▶ Step",()=>{qe(),Q<Ce&&(Q+=1),T(11)},Q<Ce),L(n,116,500,86,te?"⏸ Pause":"▶ Run",()=>{Bn()}),L(n,212,500,86,"↺ Reset",()=>{qe(),Q=0,T(11)}),n.appendChild(o(20,548,"A and B share blocks 0–1; A's first decode copies block 1.",{size:8.5,fill:e.dim}))}const En=[mn,kn,gn,wn,bn,yn,xn,zn,An,qn,Sn,Pn];function Rn(n){return[]}function Ln(){ce<4&&(ce+=1),T(4)}function Mn(){ce=0,T(4)}function Nn(){oe<3&&(oe+=1),T(5)}function Kn(){pe||(pe=!0,Me=oe),T(5)}function Dn(){oe=0,pe=!1,Me=0,T(5)}function ge(){ke!==null&&(window.clearInterval(ke),ke=null)}function On(){ge(),K<ie&&(K+=1),T(6)}function Vn(){if(ke!==null){ge(),T(6);return}K>=ie&&(K=0),ke=window.setInterval(()=>{K<ie&&(K+=1,T(6)),K>=ie&&(ge(),T(6))},760),T(6)}function jn(){ge(),K=0,T(6)}function on(n){if(n==="A"){if(G>=De)return;V===null&&(V="A"),G+=1}else{if(U>=De)return;V===null&&(V="B"),U+=1}T(7)}function Wn(){G=he,U=he,V=null,T(7)}function In(){I<re.length&&(I+=1),T(8)}function Yn(){I=0,T(8)}function Hn(){H=!H,T(9)}function Fn(){Ne||(s=s>=xe?Ee:s+1,x=!1,Fe())}function Qn(){if(x)return;J!==null&&window.clearTimeout(J);const n=s>=xe;n&&(s=Ee),x=!0,n?Fe():T(1),J=window.setTimeout(()=>{J=null,Fn()},Math.round(no.seconds(.62)*1e3))}function Se(){ue!==null&&(window.clearInterval(ue),ue=null)}function Xn(){if(ue!==null){Se(),T(2);return}ee>=3&&(ee=0),ue=window.setInterval(()=>{ee+=1,ee>=3&&(ee=3,Se()),T(2)},800),T(2)}function Gn(){Se(),ee=0,T(2)}function we(){me!==null&&(window.clearInterval(me),me=null)}function Un(){if(me!==null){we(),T(3);return}Z>=ze&&(Z=0),me=window.setInterval(()=>{Z+=1,Z>=ze&&(Z=ze,we()),T(3)},900),T(3)}function Zn(){we(),Z=Math.min(ze,Z+1),T(3)}function Jn(){we(),Z=0,T(3)}function T(n){if(Ne)return;W=Math.min(W,s-1);const c=Ye[n];if(!c)return;c.controls.beginFrame(),c.art.textContent="",We=c.controls,Ue=n,En[n](c.art),c.controls.endFrame(),We=null,c.cards.textContent="";const r=Rn();for(const _ of r){const v=document.createElement("div");v.className="ill-card";const k=document.createElement("div");k.className="k",k.textContent=_.k;const d=document.createElement("div");if(d.className="v",d.textContent=_.v,v.append(k,d),_.hint){const l=document.createElement("div");l.className="ill-card-hint",l.textContent=_.hint,v.appendChild(l)}c.cards.appendChild(v)}}function Fe(){for(let n=0;n<=3;n++)T(n)}function tn(){if(!Ne){W=Math.min(W,s-1);for(let n=0;n<Ye.length;n++)T(n)}}return tn(),{reset(){J!==null&&(window.clearTimeout(J),J=null),N!==null&&(window.clearInterval(N),N=null),Se(),we(),qe(),ge(),s=Ee,x=!1,E=0,W=Math.min(2,Ee-1),ee=0,Z=0,ce=0,oe=0,pe=!1,Me=0,K=0,G=he,U=he,V=null,I=0,H=!1,Q=0,tn()},destroy(){Ne=!0,J!==null&&(window.clearTimeout(J),J=null),N!==null&&(window.clearInterval(N),N=null),Se(),we(),qe(),ge()}}};export{zo as default};
