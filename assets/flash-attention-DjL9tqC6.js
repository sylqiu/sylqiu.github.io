import{b as l,a as Ze,s as Je,C as e,t as Ye,M as se,e as ke}from"./code-highlight-DJ3qZSC0.js";const $e=720;let ye=null,ze=null;function t(N,o,C,b={}){if(!ye)throw new Error("txt() called outside a draw");return Ye(ye,N,o,C,b)}function ve(N,o){const C=l("marker",{id:N,viewBox:"0 0 10 10",refX:"9",refY:"5",markerWidth:"5",markerHeight:"5",orient:"auto-start-reverse"});return C.appendChild(l("path",{d:"M 0 0 L 10 5 L 0 10 z",fill:o})),C}function I(N,o,C,b,A,Y,q,Z=1.2){N.appendChild(l("line",{x1:o,y1:C,x2:b,y2:A,stroke:Y,"stroke-width":Z,"marker-end":"url(#"+q+")"}))}function G(N,o,C,b,A,Y,q=!0,Z){ze?.button(o,C,b,A,Y,q,Z)}const Pe=[{id:"memory",title:"Hardware preliminary",blurb:"The CPU orchestrates; GPU programs stage tiles explicitly through SMEM and rely on caches; TPU programs hand tiles to the compiler, which schedules CMEM and the MXU. Unified memory removes explicit copies, but not HBM bandwidth.",h:590},{id:"definition",title:"Attention as softmax(QK^T)V",blurb:"Take one query Q, pair it with every key K and get those logits, then turn them into weights with a softmax, then pair each weight with its value V and sum.",h:510},{id:"naive",title:"Naive implementation",blurb:"If implemented as above, a sequence of kernels will be launched and the N×N score and probability matrices will be materialized in HBM. The trace shows CPU launches, HBM reads/writes, compute-active time, and the memory and communication traffic bill.",h:492},{id:"fused",title:"Fused attention: one kernel, no intermediates",blurb:"The same workload through PyTorch's fused SDPA. One kernel reads Q/K/V and writes O; S and P never exist as whole tensors. This is the memory-efficient SM75 path, not exactly FlashAttention, but very close.",h:446},{id:"tiling",title:"FlashAttention: better scale up KV with online-softmax update",blurb:"Q meets the new K to form a logit s. That logit updates the running maximum m and the running denominator ℓ, and produces the new weight p = exp(s − m). Then p, ℓ and the new V flow can be used to update O: p·V is accumulated and ℓ normalizes the result. Everything can be done in one kernel.",h:670}],Be=4,xe=3,et=Array.from({length:Be},(N,o)=>Array.from({length:xe},(C,b)=>Math.sin((o+1)*.7+(b+1)*.4))),tt=Array.from({length:Be},(N,o)=>Array.from({length:xe},(C,b)=>Math.cos((o+1)*.5+(b+1)*.8))),it=Array.from({length:Be},(N,o)=>Array.from({length:xe},(C,b)=>Math.cos(o*1.1+b*.7)));et.map(N=>tt.map(o=>N.reduce((C,b,A)=>C+b*o[A],0)/Math.sqrt(xe)));const at=[{title:"PyTorch SDPA",lang:"python",tag:"v2 · any GPU",note:"PyTorch is the high-level tensor library. q, k, and v are dense tensors shaped (batch, heads, sequence, head_dim); torch.float16 is the operand type. F.scaled_dot_product_attention is one fused op, not a hand-written loop. SDPBackend is an enum of kernel families and sdpa_kernel is a context manager that pins one family.",code:`import torch
import torch.nn.functional as F
from torch.nn.attention import SDPBackend, sdpa_kernel

# torch.randn allocates random-normal values. Shape:
# (batch, heads, sequence, head_dim) = (2, 8, 4096, 64).
# float16 is the matmul precision; PyTorch accumulates softmax in fp32.
q = torch.randn(2, 8, 4096, 64, device="cuda", dtype=torch.float16)
k = torch.randn_like(q)   # same shape, dtype, and device as q
v = torch.randn_like(q)

# One op fuses Q @ K^T, the 1/sqrt(d) scale, the causal mask,
# softmax, and P @ V. is_causal=True means query i sees keys j <= i.
out = F.scaled_dot_product_attention(q, k, v, is_causal=True)

# SDPBackend names the kernel families (FLASH_ATTENTION, EFFICIENT_ATTENTION,
# CUDNN_ATTENTION, MATH). sdpa_kernel pins one for the block.
with sdpa_kernel(SDPBackend.FLASH_ATTENTION):
    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)`,refs:'<p class="ill-refs"><a href="https://pytorch.org/docs/stable/generated/torch.nn.functional.scaled_dot_product_attention.html">torch.nn.functional.scaled_dot_product_attention</a> · <a href="https://pytorch.org/blog/accelerating-large-language-models/">PyTorch SDPA backends</a></p>'},{title:"Triton FA-2 forward",lang:"python",tag:"v2 · Ampere / Hopper",note:"Triton is a Python-embedded GPU kernel language: the decorated function becomes a kernel, and each program is one CTA. tl.arange builds index vectors, [:, None] adds a dimension for broadcasting, and tl.load takes a base pointer plus element offsets. BLOCK_M/BLOCK_N are compile-time tile sizes. tl.dot lowers to the target's matrix instructions; tl.max(..., 1) reduces each row.",code:`# Triton is a Python-embedded GPU language. @triton.jit turns this
# function into a kernel; each program (CTA) owns BLOCK_M query rows
# for one (batch, head) pair.
@triton.jit
def _attn_fwd(Q, K, V, O, sm_scale,
              # Element strides, not bytes. For a contiguous tensor,
              # stride_qm is head_dim and stride_qk is 1.
              stride_qz, stride_qh, stride_qm, stride_qk,
              stride_kz, stride_kh, stride_kn, stride_kk,
              stride_vz, stride_vh, stride_vn, stride_vk,
              stride_oz, stride_oh, stride_om, stride_on,
              Z, H, N_CTX,
              # tl.constexpr = known at compile time, so Triton can size
              # registers and shared memory for the tile.
              BLOCK_M: tl.constexpr, BLOCK_N: tl.constexpr,
              HEAD_DIM: tl.constexpr):
    # program_id(0) selects the query tile; program_id(1) selects
    # the flattened (batch, head) slice.
    start_m = tl.program_id(0)
    off_hz = tl.program_id(1)
    qvk_offset = off_hz * stride_qh

    # tl.arange builds a vector of indices. [:, None] makes it a column,
    # so row and column offsets broadcast into a BLOCK_M x HEAD_DIM tile.
    q = tl.load(Q + qvk_offset + start_m * BLOCK_M * stride_qm
                + tl.arange(0, BLOCK_M)[:, None] * stride_qm
                + tl.arange(0, HEAD_DIM)[None, :] * stride_qk)

    # Running softmax state, one value per query row.
    m_i = tl.full([BLOCK_M], -float("inf"), tl.float32)  # row max
    l_i = tl.zeros([BLOCK_M], tl.float32)                # row denominator
    acc = tl.zeros([BLOCK_M, HEAD_DIM], tl.float32)      # P @ V accumulator

    for start_n in range(0, N_CTX, BLOCK_N):
        # Load one BLOCK_N x HEAD_DIM K tile.
        k = tl.load(K + qvk_offset + start_n * stride_kn
                    + tl.arange(0, BLOCK_N)[:, None] * stride_kn
                    + tl.arange(0, HEAD_DIM)[None, :] * stride_kk)
        # tl.dot is the matrix multiply (tensor cores); tl.trans transposes.
        qk = tl.dot(q, tl.trans(k)) * sm_scale

        # tl.max(qk, 1) reduces along axis 1 (each row); tl.maximum is elementwise.
        m_new = tl.maximum(m_i, tl.max(qk, 1))
        # If the row max grew, rescale the old denominator.
        alpha = tl.exp(m_i - m_new)
        p = tl.exp(qk - m_new[:, None])
        # tl.sum(p, 1) is the new row sum, added to the rescaled old sum.
        l_i = l_i * alpha + tl.sum(p, 1)

        v = tl.load(V + qvk_offset + start_n * stride_vn
                    + tl.arange(0, BLOCK_N)[:, None] * stride_vn
                    + tl.arange(0, HEAD_DIM)[None, :] * stride_vk)
        # p.to(v.dtype) casts probabilities to fp16 for the tensor-core dot.
        acc = acc * alpha[:, None] + tl.dot(p.to(v.dtype), v)
        m_i = m_new

    # Divide once at the end; p stayed unnormalized through the loop.
    acc = acc / l_i[:, None]
    tl.store(O + qvk_offset + start_m * BLOCK_M * stride_om
             + tl.arange(0, BLOCK_M)[:, None] * stride_om
             + tl.arange(0, HEAD_DIM)[None, :] * stride_on, acc)`,refs:'<p class="ill-refs"><a href="https://github.com/triton-lang/triton/blob/main/python/tutorials/06-fused-attention.py">Triton fused-attention tutorial</a> · <a href="https://github.com/Dao-AILab/flash-attention">Dao-AILab/flash-attention</a></p>'},{title:"Hopper CUTLASS (FA-3)",lang:"cuda",tag:"v3 · H100 · SM90",note:"This is a CuTe/CUTLASS-style schedule sketch, not a complete translation unit. __global__ marks a host-launched kernel, __shared__ places a tile in per-CTA shared memory (SMEM), half is fp16, and barrier is an arrive/wait barrier. A TMA descriptor (TmaDescriptor, make_tma_copy) describes an asynchronous bulk copy; copy(tmaK.with(barK), ...) enqueues it. WGMMA is Hopper's warpgroup matrix instruction, and GMMA::ScaleOut says whether to overwrite or accumulate.",code:`// Sketch, not a full TU: BQ, BK, D, num_k_tiles, warp_idx,
// sQ_desc, sK_desc, and idesc come from the enclosing CUTLASS kernel.
// One CTA owns BQ query rows. Warp 0 is the producer (TMA);
// the other warps are consumers (WGMMA + online softmax).
#include <cute/tensor.hpp>
#include <cuda/barrier>

using namespace cute;   // CuTe layout/tensor vocabulary

__global__ void flash_fwd_h100(const half* Q, const half* K,
                               const half* V, half* O) {
  // __shared__ = per-CTA SMEM. alignas(128) keeps TMA/WGMMA aligned.
  __shared__ alignas(128) half sQ[BQ][D];
  __shared__ alignas(128) half sK[BK][D];
  __shared__ alignas(128) half sV[BK][D];
  __shared__ barrier barK, barV;   // mbarrier: arrive/wait for TMA

  // A TMA descriptor describes a multidimensional bulk copy. make_tma_copy
  // builds it for a tensor and a shared-memory layout.
  TmaDescriptor tmaQ = make_tma_copy(SM90_TMA_LOAD{}, Q, ...);
  TmaDescriptor tmaK = make_tma_copy(SM90_TMA_LOAD{}, K, ...);
  TmaDescriptor tmaV = make_tma_copy(SM90_TMA_LOAD{}, V, ...);
  copy(tmaQ, Q + blockIdx.x * BQ * D, sQ);   // enqueue Q tile

  if (warp_idx == 0) {                        // producer warp
    for (int kt = 0; kt < num_k_tiles; ++kt) {
      // .with(barK) attaches the barrier that signals copy completion.
      copy(tmaK.with(barK), K + kt * BK * D, sK);
      copy(tmaV.with(barV), V + kt * BK * D, sV);
    }
  } else {                                    // consumer warpgroups
    float m[BQ], l[BQ], acc[BQ][D];
    for (int kt = 0; kt < num_k_tiles; ++kt) {
      barK.wait(0);   // wait for the K tile
      // WGMMA: warpgroup matrix multiply-accumulate. ScaleOut::Zero
      // overwrites the accumulator; ScaleOut::One accumulates into it.
      wgmma(acc, sQ, sK, GMMA::ScaleOut::Zero);   // S = Q K^T
      online_softmax(acc, m, l);                  // rescale by exp(m_old - m_new)
      barV.wait(0);   // wait for the V tile
      wgmma(acc, acc, sV, GMMA::ScaleOut::One);   // O += P V
    }
  }
}`,refs:'<p class="ill-refs"><a href="https://github.com/Dao-AILab/flash-attention/tree/main/hopper">FA-3 Hopper kernels</a> · <a href="https://github.com/NVIDIA/cutlass">CUTLASS</a> · <a href="https://arxiv.org/abs/2407.08608">FlashAttention-3 paper</a></p>'},{title:"Blackwell tcgen05 (FA-4)",lang:"cuda",tag:"v4 · B200 · SM100",note:"Blackwell's tcgen05 path moves the accumulator out of registers into Tensor Memory (TMEM). tcgen05_alloc reserves TMEM columns and returns an address; tcgen05_mma issues the 2-SM matrix instruction; idesc is the instruction descriptor (dtype, shape, transpose); tcgen05_commit and mma_bar order completion; tcgen05_ld/st move the softmax tile between TMEM and registers. elect_one_sync picks one thread for the allocation.",code:`// Sketch, not a full TU: BQ, BK, D, num_k_tiles, sQ_desc, sK_desc,
// sV_desc, and idesc come from the enclosing kernel.
// A CTA pair owns 256 Q rows; K/V tiles arrive by TMA.
#include <cuda/barrier>

__global__ void flash_fwd_b200(const half* Q, const half* K,
                               const half* V, half* O) {
  __shared__ alignas(1024) half sQ[256][D];
  __shared__ alignas(1024) half sK[BK][D];
  __shared__ alignas(1024) half sV[BK][D];
  __shared__ uint32_t tmem_addr;      // TMEM base address, in columns
  __shared__ barrier barK, barV, mma_bar;

  // elect_one_sync = one thread in the warp performs the allocation.
  if (elect_one_sync()) tcgen05_alloc(&tmem_addr, 512);

  TmaDescriptor tmaK = make_tma_copy(SM100_TMA_LOAD{}, K, ...);
  TmaDescriptor tmaV = make_tma_copy(SM100_TMA_LOAD{}, V, ...);

  for (int kt = 0; kt < num_k_tiles; ++kt) {
    copy(tmaK.with(barK), K + kt * BK * D, sK);
    copy(tmaV.with(barV), V + kt * BK * D, sV);
    barK.wait(0);

    // tcgen05_mma = Blackwell 2-SM matrix multiply-accumulate.
    // idesc describes operand dtype/shape/transpose; ScaleOut::Zero resets.
    tcgen05_mma(tmem_addr + 0, sQ_desc, sK_desc, idesc,
                GMMA::ScaleOut::Zero, mma_bar);
    tcgen05_commit(mma_bar);   // make the MMA visible to the barrier
    mma_bar.wait(0);

    // tcgen05_ld/st copy between TMEM and registers around the softmax.
    tcgen05_ld(tmem_addr + 0, s_reg);     // S tile -> registers
    online_softmax(s_reg, m, l);
    tcgen05_st(s_reg, tmem_addr + 0);     // P tile -> TMEM
    barV.wait(0);
    tcgen05_mma(tmem_addr + 256, tmem_addr + 0, sV_desc, idesc,
                GMMA::ScaleOut::One, mma_bar);   // O += P V
  }
}`,refs:'<p class="ill-refs"><a href="https://github.com/Dao-AILab/flash-attention">Dao-AILab/flash-attention (v4)</a> · <a href="https://docs.nvidia.com/cuda/cuda-c-programming-guide/">CUDA tcgen05 / TMEM guide</a></p>'},{title:"AMD ROCm (CDNA3)",lang:"python",tag:"MI300 · MFMA",note:"CDNA3 is AMD's data-center GPU architecture, and MFMA is its matrix instruction. The Triton loop is the same as the NVIDIA card, but the launch knobs differ: matrix_instr_nonkdim=32 selects 32x32 MFMA shapes, waves_per_eu controls how many wavefronts share a compute unit, and num_stages pipelines shared-memory (LDS) loads. grid is the number of programs; each owns BLOCK_M query rows.",code:`# CDNA3 (MI300): the same online-softmax loop, lowered to MFMA.
# Triton launch knobs select 32x32 MFMA shapes and LDS/occupancy tradeoffs.
@triton.jit
def _attn_fwd_rocm(Q, K, V, O, sm_scale, stride_m, stride_k, N_CTX,
                   BLOCK_M: tl.constexpr, BLOCK_N: tl.constexpr,
                   HEAD_DIM: tl.constexpr):
    # off_m is the first query row owned by this program.
    off_m = tl.program_id(0) * BLOCK_M

    # One running softmax state per query row, in fp32.
    m_i = tl.full([BLOCK_M], -float("inf"), tl.float32)
    l_i = tl.zeros([BLOCK_M], tl.float32)
    acc = tl.zeros([BLOCK_M, HEAD_DIM], tl.float32)

    # tl.arange + [:, None] builds the row indices; [None, :] builds columns.
    q = tl.load(Q + off_m * stride_m
                + tl.arange(0, BLOCK_M)[:, None] * stride_m
                + tl.arange(0, HEAD_DIM)[None, :])

    for start_n in range(0, N_CTX, BLOCK_N):
        k = tl.load(K + start_n * stride_k
                    + tl.arange(0, BLOCK_N)[:, None] * stride_k
                    + tl.arange(0, HEAD_DIM)[None, :])
        # tl.dot lowers to MFMA on CDNA; the math is unchanged.
        qk = tl.dot(q, tl.trans(k)) * sm_scale
        m_new = tl.maximum(m_i, tl.max(qk, 1))
        alpha = tl.exp(m_i - m_new)
        p = tl.exp(qk - m_new[:, None])
        l_i = l_i * alpha + tl.sum(p, 1)

        v = tl.load(V + start_n * stride_k
                    + tl.arange(0, BLOCK_N)[:, None] * stride_k
                    + tl.arange(0, HEAD_DIM)[None, :])
        # Cast p to fp16 so the MFMA operand matches v.
        acc = acc * alpha[:, None] + tl.dot(p.to(tl.float16), v)
        m_i = m_new

    tl.store(O + off_m * stride_m
             + tl.arange(0, BLOCK_M)[:, None] * stride_m
             + tl.arange(0, HEAD_DIM)[None, :], acc / l_i[:, None])

# grid = number of programs. num_warps/num_stages and the MFMA shape
# are launch-time tuning knobs; waves_per_eu limits occupancy per CU.
_attn_fwd_rocm[(grid_m, grid_h)](..., num_warps=8, num_stages=2,
                                 matrix_instr_nonkdim=32, waves_per_eu=1)`,refs:'<p class="ill-refs"><a href="https://github.com/ROCm/composable_kernel">Composable Kernel</a> · <a href="https://rocm.docs.amd.com/">ROCm docs</a> · <a href="https://github.com/triton-lang/triton">Triton on AMD</a></p>'},{title:"TPU Pallas",lang:"python",tag:"TPU v5e / v6e",note:"Pallas is JAX's kernel language for TPU and GPU. pl.pallas_call launches a kernel over a grid; pl.BlockSpec says which slice of each input the program sees and how the block index maps to it. q_ref[...] reads the block and o_ref[...] = ... writes it. jnp is JAX's NumPy-like API; jax.ShapeDtypeStruct declares the output shape and dtype. XLA maps the block to CMEM and the MXU.",code:`import jax
import jax.numpy as jnp
from jax.experimental import pallas as pl

# Pallas passes each input as a ref (a view of one block), not a whole tensor.
def flash_kernel(q_ref, k_ref, v_ref, o_ref, *, BQ: int, BK: int, D: int):
    # q_ref[...] reads the current block into a JAX array; astype is a cast.
    q = q_ref[...].astype(jnp.float32)

    # Running softmax state. jnp.full/zeros allocate arrays on the TPU.
    m = jnp.full((BQ,), -jnp.inf, jnp.float32)
    l = jnp.zeros((BQ,), jnp.float32)
    acc = jnp.zeros((BQ, D), jnp.float32)

    for kt in range(k_ref.shape[0]):
        k = k_ref[kt].astype(jnp.float32)
        v = v_ref[kt].astype(jnp.float32)

        # jnp.dot lowers to the MXU; k.T is a transpose view.
        s = jnp.dot(q, k.T) * (1.0 / jnp.sqrt(D))
        # jnp.max(..., axis=1) reduces each row; jnp.maximum is elementwise.
        m_new = jnp.maximum(m, jnp.max(s, axis=1))
        alpha = jnp.exp(m - m_new)
        p = jnp.exp(s - m_new[:, None])
        l = l * alpha + jnp.sum(p, axis=1)
        # [:, None] broadcasts the row scale across the D columns.
        acc = acc * alpha[:, None] + jnp.dot(p.astype(v.dtype), v)
        m = m_new

    # o_ref[...] = ... writes the output block back to HBM.
    o_ref[...] = (acc / l[:, None]).astype(o_ref.dtype)

# pl.pallas_call launches the kernel. grid says how many programs run;
# each BlockSpec maps a program index to an input/output block.
def flash_attention(q, k, v, BQ=128, BK=128):
    return pl.pallas_call(
        flash_kernel,
        grid=(q.shape[0] // BQ,),
        in_specs=[
            pl.BlockSpec((BQ, q.shape[-1]), lambda i: (i, 0)),
            pl.BlockSpec((q.shape[0] // BK, BK, k.shape[-1]), lambda i: (0, 0, 0)),
            pl.BlockSpec((q.shape[0] // BK, BK, v.shape[-1]), lambda i: (0, 0, 0)),
        ],
        out_specs=pl.BlockSpec((BQ, v.shape[-1]), lambda i: (i, 0)),
        out_shape=jax.ShapeDtypeStruct((q.shape[0], v.shape[-1]), q.dtype),
    )(q, k, v)`,refs:'<p class="ill-refs"><a href="https://github.com/jax-ml/jax/tree/main/jax/experimental/pallas/ops/tpu/attention">Pallas TPU attention</a> · <a href="https://jax.readthedocs.io/en/latest/pallas/index.html">Pallas docs</a> · <a href="https://arxiv.org/abs/2308.14089">Pallas paper</a></p>'},{title:"FP8 variant",lang:"python",tag:"Hopper / Blackwell",note:"FP8 is a storage and matmul format, not a softmax format. tl.float8e4nv is the E4M3 variant (4 exponent bits, 3 mantissa bits). per_tile_quant is a stand-in for a quantization helper that returns the FP8 tile plus a scale; the scales are applied after the dot. m, l, and acc stay in fp32 because exponentiation and accumulation lose too much precision in FP8.",code:`# FP8 on Hopper/Blackwell: quantize operands per tile, accumulate in fp32.
# The softmax state stays fp32; only the matmul operands are low precision.
# per_tile_quant is a helper: it returns (fp8_tile, scale) for each tile.
q8, q_scale = per_tile_quant(q, axis=-1, dtype=tl.float8e4nv)
k8, k_scale = per_tile_quant(k, axis=-1, dtype=tl.float8e4nv)
v8, v_scale = per_tile_quant(v, axis=-1, dtype=tl.float8e4nv)

# The dot sees fp8 operands; the per-tile scales are applied afterwards.
s = tl.dot(q8, tl.trans(k8)) * (q_scale[:, None] * k_scale[None, :]) * sm_scale
m_new = tl.maximum(m_i, tl.max(s, 1))
p = tl.exp(s - m_new[:, None])
l_i = l_i * tl.exp(m_i - m_new) + tl.sum(p, 1)
# Cast p down for the P @ V dot, then undo v_scale in fp32.
acc = acc * tl.exp(m_i - m_new)[:, None] + tl.dot(p.to(tl.float8e4nv), v8) * v_scale
m_i = m_new`,refs:'<p class="ill-refs"><a href="https://arxiv.org/abs/2407.08608">FlashAttention-3</a> · <a href="https://github.com/Dao-AILab/flash-attention">FP8 kernels</a> · <a href="https://docs.nvidia.com/deeplearning/transformer-engine/">Transformer Engine</a></p>'}];function Se(N){return ke(N).replace(/"/g,"&quot;")}function lt(){const N='<p>The equation is fixed; the kernel is a schedule. Each release moves the same online-softmax loop onto a different memory path and matrix unit. The snippets are representative sketches, not drop-in code — the links point at the production kernels.</p><p class="kernel-note"><strong>Reading guide.</strong> B/H/N/D mean batch, heads, sequence length, and head dimension. BQ/BK and BLOCK_M/BLOCK_N are tile sizes. HBM is global memory; SMEM/LDS is per-SM shared memory; TMEM is Blackwell tensor memory; CMEM is TPU on-chip memory. MMA, WGMMA, tcgen05, MFMA, and MXU are matrix instructions or units. Strides are in elements, not bytes.</p>',o='<div class="kernel-table-wrap"><table class="kernel-table"><thead><tr><th>Release</th><th>Year</th><th>Hardware</th><th>Schedule change</th></tr></thead><tbody><tr><td>v1</td><td>2022</td><td>A100 · SM80</td><td>IO-aware tiling; recompute S/P instead of storing them.</td></tr><tr><td>v2</td><td>2023</td><td>A100 / H100</td><td>Better work partitioning; fewer non-matmul FLOPs; causal fast path.</td></tr><tr><td>v3</td><td>2024</td><td>H100 · SM90</td><td>Warp specialization, TMA, WGMMA, FP8.</td></tr><tr><td>v4</td><td>2025</td><td>B200 · SM100</td><td>tcgen05 MMA, Tensor Memory, 2-SM cooperation.</td></tr></tbody></table></div><p class="kernel-note">Upstream versions are FlashAttention releases. Triton, ROCm, and Pallas are ports of the same algorithm to other toolchains.</p>',C=at.map(A=>'<h3 class="kernel-h">'+ke(A.title)+'</h3><p class="kernel-note">'+ke(A.note)+'</p><pre data-lang="'+A.lang+'" data-title="'+Se(A.title)+'" data-tag="'+Se(A.tag)+'"><code>'+ke(A.code.trim())+"</code></pre>"+A.refs);return[N,o,...C,'<p class="ill-refs"><strong>More:</strong> <a href="https://github.com/Dao-AILab/flash-attention">Dao-AILab/flash-attention</a> · <a href="https://github.com/NVIDIA/cutlass">CUTLASS</a> · <a href="https://github.com/triton-lang/triton">Triton</a> · <a href="https://github.com/jax-ml/jax/tree/main/jax/experimental/pallas">Pallas</a> · <a href="https://arxiv.org/abs/2205.14135">FlashAttention</a> · <a href="https://arxiv.org/abs/2307.08691">FlashAttention-2</a> · <a href="https://arxiv.org/abs/2407.08608">FlashAttention-3</a></p>']}Pe.push({id:"kernels",title:"Kernel implementations: versions and hardware variants",blurb:"v1 through v4 keep the same online-softmax math and move it across memory hierarchies and matrix units. Below: a representative kernel for each path, from the PyTorch dispatch to Triton, CUTLASS on Hopper, tcgen05 on Blackwell, ROCm, Pallas on TPU, and the FP8 variant.",h:160,prose:lt()});const st=N=>{let o=1,C=!1,b=0,A=0,Y=[!1,!1,!1,!1],q=null,Z=0,pe=!1,me="gpu",v=0,ae=!1,le=null,y=0,j=!1,L=0;const $=[!1,!1,!1,!1];let R=0,U=null,oe=0,he=!1;const Me=document.createElement("div");Me.className="ill";const re=[];Pe.forEach((i,n)=>{const s=document.createElement("section");s.className="ill-sec",s.id="ill-"+i.id;const u=document.createElement("div");u.className="ill-sec-head";const m=document.createElement("h2");m.textContent=n+1+" · "+i.title;const h=document.createElement("div");h.className="ill-sec-ctl",u.append(m,h);const d=document.createElement("p");d.className="ill-sec-blurb",d.textContent=i.blurb;const p=document.createElement("div");p.className="ill-fig";const g=i.id==="fused"||i.id==="kernels",r=l("svg",{viewBox:"0 0 "+$e+" "+i.h,role:g?"img":"group","aria-label":i.title}),c=l("g",{class:"ill-art"});r.appendChild(c);const T=Ze(r);if(p.appendChild(r),s.append(u,d,p),i.prose){const a=document.createElement("div");a.className="ill-prose",a.innerHTML=i.prose.map(f=>f.trim().startsWith("<")?f:"<p>"+f+"</p>").join(""),Je(a),s.appendChild(a)}Me.appendChild(s),re.push({svg:r,art:c,controls:T,ctl:h,section:s})}),N.appendChild(Me);const fe=new Set;let ce=null;if("IntersectionObserver"in window){ce=new IntersectionObserver(i=>{for(const n of i){const s=re.findIndex(u=>u.section===n.target);s<0||(n.isIntersecting?fe.add(s):fe.delete(s),s===1&&n.isIntersecting&&C&&q===null?(Z=performance.now(),q=window.requestAnimationFrame(be)):s===1&&!n.isIntersecting&&q!==null&&(window.cancelAnimationFrame(q),q=null),s===4&&n.isIntersecting&&j&&U===null?(oe=performance.now(),U=window.requestAnimationFrame(_e)):s===4&&!n.isIntersecting&&U!==null&&(window.cancelAnimationFrame(U),U=null))}},{rootMargin:"160px 0px"});for(const{section:i}of re)ce.observe(i)}const De=[Ee,qe,He,Ie,Re,Xe];function Q(i){const{art:n,controls:s}=re[i];for(ze=s,s.beginFrame();n.firstChild;)n.removeChild(n.firstChild);ye=n,De[i](n),s.endFrame(),ye=null,ze=null}function Oe(){for(let i=0;i<re.length;i++)Q(i)}function qe(i){i.appendChild(ve("arw-def",e.dim));const n=30,s=70,u=70,m=70,h=150,d=232,p=310,g=[80,130,180,230],r=[180,275,370,465],c=Math.min(1,Math.max(0,A)),T=se.ease(c),a={x:n+s/2,y:g[b]+15},f=g[b]+15,x=w=>Math.min(1,Math.max(0,w));t(20,24,"one Q  →  every K  →  softmax  →  every V  →  one O",{size:10,weight:700,fill:e.fg}),t(20,40,"each Q loops over the K/V tokens; the animation runs the loop for you",{size:8.5,fill:e.dim}),t(n,58,"Q loop",{size:9,weight:700,fill:e.dim}),g.forEach((w,O)=>{const z=O===b;i.appendChild(l("rect",{x:n,y:w,width:s,height:30,rx:6,fill:z?e.accent:e.panel2,"fill-opacity":z?.18:.55,stroke:z?e.accent:e.line,"stroke-width":z?1.6:1})),t(n+s/2,w+19,"Q",{anchor:"middle",size:11,weight:700,fill:z?e.fg:e.dim,mono:!0})}),t(n,272,"one Q at a time",{size:8.5,fill:e.dim}),t(180,58,"K loop · every key",{size:9,weight:700,fill:e.dim}),t(180,296,"V loop · every value",{size:9,weight:700,fill:e.dim});const M=(w,O,z,K,_,E=32,V=20)=>{_<=.02||(i.appendChild(l("rect",{x:w-E/2,y:O-V/2,width:E,height:V,rx:5,fill:K,"fill-opacity":.08+.16*_,stroke:K,"stroke-opacity":.6*_})),t(w,O+3.5,z,{anchor:"middle",size:7.5,fill:K,mono:!0}))};if(r.forEach((w,O)=>{const z={x:w+m/2,y:h};i.appendChild(l("rect",{x:w,y:u,width:m,height:30,rx:6,fill:o>=1?e.ok:e.panel2,"fill-opacity":o>=1?.16:.55,stroke:o>=1?e.ok:e.line})),t(w+m/2,u+19,"K",{anchor:"middle",size:11,weight:700,fill:o>=1?e.fg:e.dim,mono:!0});const K=o>=3;if(i.appendChild(l("rect",{x:w,y:p,width:m,height:30,rx:6,fill:K?e.purple:e.panel2,"fill-opacity":K?.16:.55,stroke:K?e.purple:e.line})),t(w+m/2,p+19,"V",{anchor:"middle",size:11,weight:700,fill:K?e.fg:e.dim,mono:!0}),o===1&&c>0&&c<.9){const _={x:a.x+(z.x-a.x)*T,y:a.y+(z.y-a.y)*T},E={x:z.x,y:u+15+(z.y-(u+15))*T};M(_.x,_.y,"Q",e.accent,.95),M(E.x,E.y,"K",e.ok,.95)}if(o===1&&c>.68&&M(z.x,z.y,"logit",e.warn,1,44,20),o===2&&c<.52){const _=x(c/.52),E=1-Math.pow(1-_,3);M(z.x+(360-z.x)*E,h+(190-h)*E,"logit",e.warn,1,44,20)}if(o>=2){const _=o===2?x((c-.42)/.58):1,V=Math.max(3,[28,48,58,36][O]*_);i.appendChild(l("rect",{x:z.x-V/2,y:d,width:V,height:10,rx:5,fill:e.ok,"fill-opacity":.75,stroke:e.ok,"stroke-opacity":.8}))}if(o>=3){const _=x(c/.45),E=1-Math.pow(1-_,3),V=w+m/2;_<.98&&M(V,d+10+(p+15-(d+10))*E,"w",e.ok,1,22,16);const de=x((_-.55)/.2)*(1-x((c-.48)/.2));de>.02&&M(V,p+15,"w·V",e.purple,de,34,16);const J=x((c-.45-O*.05)/.5);J>0&&J<1&&M(V+(640-V)*J,p+15+(f-(p+15))*J,"w·V",e.purple,1-J,34,16)}}),o===2){const w=x((c-.2)/.25);M(360,190,"Σ",e.teal,w,44,24),w>.2&&t(360,214,"denominator",{anchor:"middle",size:7.5,fill:e.teal})}else o===1&&t(170,h-5,"logits",{size:8.5,fill:e.warn,anchor:"end"});(o===2&&x((c-.42)/.58)>0||o>=3)&&t(170,d+8,"weights",{size:8.5,fill:e.ok,anchor:"end"}),t(590,58,"O loop · one per Q",{size:9,weight:700,fill:e.dim}),g.forEach((w,O)=>{const z=O===b,K=Y[O],_=K||z&&o>=3;i.appendChild(l("rect",{x:590,y:w,width:100,height:30,rx:6,fill:_?e.purple:e.panel2,"fill-opacity":_?K?.22:.12+.1*c:.55,stroke:_?e.purple:e.line,"stroke-width":z?1.5:1})),t(640,w+19,"O",{anchor:"middle",size:11,weight:700,fill:_?e.fg:e.dim,mono:!0})}),t(590,272,"one O per Q",{size:8.5,fill:e.dim});const H=["","1 · Merge the active Q with every K at once; each pair becomes a logit.","2 · Merge the logits into the softmax denominator; normalize them into weights.","3 · Merge each weight with its V; sum the weighted values into O. Then the next Q begins."][o];t(20,424,H,{size:10,fill:e.fg}),G(i,20,446,82,"▶ Step",()=>{Ne()}),G(i,110,446,92,C?"⏸ Pause":"▶ Run",()=>{Fe()}),G(i,210,446,80,"↺ Reset",()=>{Qe()}),t(305,464,"step "+o+" / 3",{size:9.5,fill:e.dim,mono:!0}),t(20,492,"The inner loop is over K/V; the outer loop is over Q.",{size:9,fill:e.dim})}function ee(){Q(1)}function te(){C=!1,q!==null&&(window.cancelAnimationFrame(q),q=null)}function Ae(i=!1){q!==null&&(window.cancelAnimationFrame(q),q=null),C=!0,pe=i,Z=performance.now(),ee(),q=window.requestAnimationFrame(be)}function be(i){if(q=null,!C)return;const n=Math.min(.05,(i-Z)/1e3);Z=i;const s=se.seconds(o===1?1.15:o===2?1.25:1.35);if(A+=n/s,A>=1)if(A=0,o===1){if(pe){A=1,te(),ee();return}o=2}else if(o===2){if(pe){A=1,te(),ee();return}o=3}else{if(Y[b]=!0,pe){A=1,te(),ee();return}b=(b+1)%4,o=1}ee(),C&&(ce===null||fe.has(1))&&(q=window.requestAnimationFrame(be))}function Ne(){te(),A>0&&(o===1?o=2:o===2?o=3:(b=(b+1)%4,o=1),A=0),Ae(!0)}function Fe(){if(C){te(),ee();return}Ae(!1)}function Qe(){te(),b=0,o=1,A=0,Y=[!1,!1,!1,!1],ee()}function Ee(i){i.appendChild(ve("arw-mem",e.dim));const n=me==="gpu",s=me==="tpu",u=(h,d,p,g,r,c,T,a=!1)=>{i.appendChild(l("rect",{x:h,y:d,width:p,height:g,rx:7,fill:e.panel,"fill-opacity":a?.3:.7,stroke:T,"stroke-opacity":a?.28:.7})),t(h+12,d+15,r,{size:10,weight:700,fill:a?e.dim:T}),t(h+12,d+g-7,c,{size:8,fill:e.dim})};i.appendChild(l("rect",{x:20,y:20,width:680,height:52,rx:9,fill:e.panel,"fill-opacity":.55,stroke:e.line})),t(34,40,"CPU host",{size:11,weight:700,fill:e.fg}),t(34,56,"launches kernels · schedules DMA · owns page tables / coherence",{size:8.5,fill:e.dim}),t(688,40,"control plane",{size:8,fill:e.dim,anchor:"end"}),I(i,185,72,185,126,e.dim,"arw-mem"),I(i,535,72,535,126,e.dim,"arw-mem"),t(195,94,"launch / DMA",{size:8,fill:e.dim}),t(545,94,"launch / DMA",{size:8,fill:e.dim}),i.appendChild(l("rect",{x:20,y:100,width:330,height:240,rx:10,fill:e.panel,"fill-opacity":n?.4:.18,stroke:e.accent,"stroke-opacity":n?.55:.2})),t(34,118,"GPU",{size:13,weight:700,fill:n?e.accent:e.dim}),t(335,118,n?"selected":"dimmed",{size:7.5,fill:n?e.accent:e.dim,anchor:"end"}),u(35,128,300,42,"HBM3","80 GB · 3.35 TB/s",e.accent,!n),u(95,184,180,38,"L2 cache","50 MB · shared by SMs",e.teal,!n),i.appendChild(l("rect",{x:35,y:238,width:300,height:86,rx:8,fill:e.panel,"fill-opacity":n?.55:.25,stroke:e.accent,"stroke-opacity":n?.5:.2})),t(47,256,"SM · streaming multiprocessor",{size:9,weight:700,fill:e.dim}),t(47,274,"SMEM 228 KB · tensor cores",{size:8.5,fill:n?e.fg:e.dim,mono:!0}),t(47,292,"explicit tiling",{size:8.5,fill:n?e.fg:e.dim}),t(47,308,"caches help; tiling decides",{size:8.5,fill:n?e.warn:e.dim}),I(i,185,170,185,184,e.dim,"arw-mem"),I(i,185,222,185,238,e.dim,"arw-mem"),I(i,210,238,210,222,e.dim,"arw-mem"),I(i,210,184,210,170,e.dim,"arw-mem"),t(220,180,"3.35 TB/s",{size:8,fill:n?e.accent:e.dim,mono:!0}),t(220,233,"on-chip",{size:8,fill:e.dim}),i.appendChild(l("rect",{x:370,y:100,width:330,height:240,rx:10,fill:e.panel,"fill-opacity":s?.4:.18,stroke:e.purple,"stroke-opacity":s?.55:.2})),t(384,118,"TPU",{size:13,weight:700,fill:s?e.purple:e.dim}),t(685,118,s?"selected":"dimmed",{size:7.5,fill:s?e.purple:e.dim,anchor:"end"}),u(385,128,300,42,"HBM","95 GB · 2.76 TB/s",e.purple,!s),u(445,184,180,38,"CMEM","compiler-managed SRAM",e.teal,!s),i.appendChild(l("rect",{x:385,y:238,width:300,height:86,rx:8,fill:e.panel,"fill-opacity":s?.55:.25,stroke:e.purple,"stroke-opacity":s?.5:.2})),t(397,256,"MXU + vector unit",{size:9,weight:700,fill:e.dim}),t(397,274,"systolic array · softmax",{size:8.5,fill:s?e.purple:e.dim,mono:!0}),t(397,292,"compiler-scheduled DMA",{size:8.5,fill:s?e.fg:e.dim}),t(397,308,"block shapes, not caches",{size:8.5,fill:s?e.warn:e.dim}),I(i,535,170,535,184,e.dim,"arw-mem"),I(i,535,222,535,238,e.dim,"arw-mem"),I(i,560,238,560,222,e.dim,"arw-mem"),I(i,560,184,560,170,e.dim,"arw-mem"),t(570,180,"2.76 TB/s",{size:8,fill:s?e.purple:e.dim,mono:!0}),t(570,233,"on-chip",{size:8,fill:e.dim}),i.appendChild(l("rect",{x:20,y:352,width:680,height:94,rx:9,fill:e.panel,"fill-opacity":.55,stroke:e.teal,"stroke-opacity":.45})),t(34,372,"bandwidth ladder · H100-class · approximate",{size:9.5,weight:700,fill:e.teal}),[{label:"HBM",value:"3.35 TB/s",frac:3.35/30,color:e.accent},{label:"L2 / on-chip path",value:"~10 TB/s",frac:10/30,color:e.teal},{label:"SMEM → RF",value:"~30 TB/s agg.",frac:1,color:e.ok}].forEach((h,d)=>{const p=382+d*16;t(34,p+8,h.label,{size:8,fill:e.dim}),i.appendChild(l("rect",{x:150,y:p,width:290,height:8,rx:4,fill:e.panel2,stroke:e.line})),i.appendChild(l("rect",{x:150,y:p,width:Math.max(2,290*h.frac),height:8,rx:4,fill:h.color,"fill-opacity":.85})),t(455,p+8,h.value,{size:8,fill:h.color,mono:!0})}),t(34,438,"TB/s, approximate; compute FLOP/s is a separate axis",{size:7.5,fill:e.dim}),i.appendChild(l("rect",{x:20,y:462,width:680,height:70,rx:9,fill:e.panel,"fill-opacity":.5,stroke:e.teal,"stroke-opacity":.45})),t(34,482,"Unified memory · the case",{size:10.5,weight:700,fill:e.teal}),t(34,500,"CPU and accelerator share one address space; no explicit H2D/D2H copies",{size:8.5,fill:e.fg}),t(34,516,"still HBM-bound; coherence and capacity are the trade-offs",{size:8.5,fill:e.warn}),G(i,20,548,90,n?"✓ GPU":"GPU",()=>{me="gpu",Q(0)},!0,{pressed:n}),G(i,118,548,90,s?"✓ TPU":"TPU",()=>{me="tpu",Q(0)},!0,{pressed:s}),t(220,566,"toggle target: architectures and scheduling differ",{size:8.5,fill:e.dim})}function ue(){le!==null&&(window.clearTimeout(le),le=null),ae=!1}function Ve(){if(ae){ue(),Q(2);return}v>=4&&(v=0),ae=!0;const i=()=>{if(ae){if(v>=4){ae=!1,le=null,Q(2);return}v+=1,Q(2),le=window.setTimeout(i,950)}};le=window.setTimeout(i,500),Q(2)}function Le(){ue(),v=v>=4?0:v+1,Q(2)}function Ue(){ue(),v=0,Q(2)}function He(i){const n={total:61.3,steps:[{label:"QKᵀ",cpu:[.46,6.06],gpu:[5.86,15.61],kind:"tensor",kernel:"turing_fp16_s1688gemm",read:"Q, K",write:"S",readBytes:"32 MiB",writeBytes:"1 GiB",color:e.ok},{label:"scale/mask",cpu:[6.16,6.34],gpu:[15.61,24.38],kind:"vector",kernel:"vectorized_elementwise",read:"S",write:"S",readBytes:"1 GiB",writeBytes:"1 GiB",color:e.warn},{label:"softmax",cpu:[6.36,10.33],gpu:[24.38,54.11],kind:"vector",kernel:"cunn_SoftMaxForward",read:"S",write:"P",readBytes:"1 GiB",writeBytes:"1 GiB",color:e.warn},{label:"PV",cpu:[10.35,10.6],gpu:[54.11,61.25],kind:"tensor",kernel:"turing_fp16_s1688gemm",read:"P, V",write:"O",readBytes:"1.01 GiB",writeBytes:"16 MiB",color:e.ok}]},s=150,u=680,m=a=>s+a/n.total*(u-s),h=a=>a/n.total*(u-s),d=a=>v===a+1,p=a=>v>a+1,g=(a,f,x,M,H,w,O=18,z=6.5)=>{i.appendChild(l("rect",{x:a,y:f,width:Math.max(2,x),height:O,rx:3,fill:M,"fill-opacity":w?.28:.07,stroke:M,"stroke-opacity":w?.95:.22}));const K=O<=14?f+O-3.5:f+O/2+2.5;x>36&&t(a+5,K,H,{size:z,fill:w?M:e.dim,mono:!0})};t(20,24,"naive attention · real trace",{size:11,weight:700,fill:e.fg}),t(20,42,"Tesla T4 · torch 2.11.0+cu130 · B=4 H=8 N=4096 D=64 · FP16",{size:8,fill:e.dim}),t(688,24,"wall 61.3 ms · GPU active 55.4 ms",{size:8,fill:e.dim,anchor:"end"}),t(688,42,"peak 2.22 GB",{size:8,fill:e.warn,anchor:"end"}),t(s,56,"0 ms",{size:7,fill:e.dim,mono:!0}),t(u,56,"61.3 ms",{size:7,fill:e.dim,anchor:"end",mono:!0}),i.appendChild(l("line",{x1:s,y1:60,x2:u,y2:60,stroke:e.line,"stroke-opacity":.7})),i.appendChild(l("line",{x1:s,y1:58,x2:s,y2:62,stroke:e.dim,"stroke-opacity":.6})),i.appendChild(l("line",{x1:u,y1:58,x2:u,y2:62,stroke:e.dim,"stroke-opacity":.6})),t(20,77,"CPU",{size:8.5,weight:700,fill:e.dim}),n.steps.forEach((a,f)=>{const x=d(f)||p(f);g(m(a.cpu[0]),66,h(a.cpu[1]-a.cpu[0]),e.dim,a.label,x,14,7)}),i.appendChild(l("rect",{x:m(10.68),y:83,width:h(61.27-10.68),height:6,rx:3,fill:e.panel2,stroke:e.line})),t(m(10.68)+4,98,"CPU waits on GPU",{size:7,fill:e.dim}),t(20,121,"GPU stream",{size:8.5,weight:700,fill:e.dim}),n.steps.forEach((a,f)=>{const x=d(f)||p(f);g(m(a.gpu[0]),108,h(a.gpu[1]-a.gpu[0]),a.color,a.label+" "+(a.gpu[1]-a.gpu[0]).toFixed(1)+" ms",x,18,6.5)}),t(m(0)+4,137,"idle / launch",{size:6.5,fill:e.bad}),t(20,165,"HBM traffic",{size:8.5,weight:700,fill:e.dim}),n.steps.forEach((a,f)=>{const x=d(f)||p(f),M=m(a.gpu[0]),H=h(a.gpu[1]-a.gpu[0]);g(M,148,H,a.kind==="tensor"?e.ok:e.warn,"read "+a.read,x,13,7.5),g(M,164,H,e.bad,"write "+a.write,x,13,7.5)}),t(20,197,"compute active",{size:8.5,weight:700,fill:e.dim}),n.steps.forEach((a,f)=>{const x=d(f)||p(f);g(m(a.gpu[0]),187,h(a.gpu[1]-a.gpu[0]),a.kind==="tensor"?e.ok:e.warn,a.kind,x,13,7.5)}),t(20,224,"HBM buffers",{size:8.5,weight:700,fill:e.dim});const r=(a,f,x,M,H,w)=>{i.appendChild(l("rect",{x:a,y:232,width:f,height:26,rx:5,fill:M?H:e.panel2,"fill-opacity":M?.18:.45,stroke:M?H:e.line})),t(a+6,249,x,{size:8.5,fill:M?e.fg:e.dim,mono:!0}),t(a+f-6,249,w,{size:6.5,fill:M?H:e.dim,anchor:"end",mono:!0})};r(150,58,"Q",!0,e.accent,"16 MiB"),r(214,58,"K",!0,e.accent,"16 MiB"),r(278,58,"V",!0,e.accent,"16 MiB"),r(342,82,"S",v>=1,e.bad,"1 GiB"),r(430,82,"P",v>=3,e.purple,"1 GiB"),r(518,58,"O",v>=4,e.ok,"16 MiB"),t(586,249,v>=3?"peak: S + P":v>=1?"S live (1 GiB)":"Q/K/V only",{size:7.5,fill:v>=3?e.bad:v>=1?e.warn:e.dim});const c=v>0?n.steps[v-1]:null;i.appendChild(l("rect",{x:20,y:276,width:680,height:96,rx:9,fill:e.panel,"fill-opacity":.55,stroke:c?c.color:e.line,"stroke-opacity":.55})),c?(t(34,298,c.label+" · "+(c.gpu[1]-c.gpu[0]).toFixed(2)+" ms GPU",{size:10.5,weight:700,fill:c.color}),t(34,316,"kernel: "+c.kernel,{size:8,fill:e.fg,mono:!0}),t(34,334,"HBM: read "+c.readBytes+" · write "+c.writeBytes,{size:8.5,fill:e.fg}),t(34,352,"buffers: "+(v>=4?"S, P, and O live":v>=3?"S and P live":v>=1?"S live":"Q/K/V live"),{size:8.5,fill:e.warn})):(t(34,298,"baseline · Q/K/V resident in HBM",{size:10,weight:700,fill:e.accent}),t(34,316,"Press Play or Step to advance through the captured trace.",{size:8.5,fill:e.fg}),t(34,334,"CPU launches; GPU work is serialized on one stream.",{size:8.5,fill:e.dim})),t(20,396,"CPU enqueues all four kernels by 10.6 ms; the GPU spends 55.4 ms executing.",{size:8,fill:e.dim}),t(20,414,"HBM bytes are derived from tensor shapes; timing comes from the captured T4 profile.",{size:8,fill:e.dim});const T=v>0?m(n.steps[v-1].gpu[1]):m(0);i.appendChild(l("line",{x1:T,y1:60,x2:T,y2:260,stroke:e.accent,"stroke-opacity":.7,"stroke-dasharray":"3 3"})),G(i,20,446,100,ae?"⏸ Pause":"▶ Play",()=>{Ve()}),G(i,130,446,90,"▶ Step",()=>{Le()}),G(i,230,446,90,"↺ Reset",()=>{Ue()}),t(340,463,"step "+v+" / 4",{size:9.5,fill:e.dim,mono:!0})}function Ie(i){const m=g=>150+g/27.1*530,h=g=>g/27.1*530,d=(g,r,c,T,a,f=16,x=7.5)=>{i.appendChild(l("rect",{x:g,y:r,width:c,height:f,rx:3,fill:T,"fill-opacity":.24,stroke:T,"stroke-opacity":.85}));const M=f<=14?r+f-3.5:r+f/2+2.7;t(g+5,M,a,{size:x,fill:T,mono:!0})};t(20,24,"fused attention · real trace",{size:11,weight:700,fill:e.fg}),t(20,42,"Tesla T4 · torch 2.11.0+cu130 · B=4 H=8 N=4096 D=64 · FP16",{size:8,fill:e.dim}),t(688,24,"18.9 ms GPU · 64 MiB peak",{size:8,fill:e.teal,anchor:"end"}),t(688,42,"1 kernel · no S/P",{size:8,fill:e.fg,anchor:"end"}),t(150,56,"0 ms",{size:7,fill:e.dim,mono:!0}),t(680,56,"27.1 ms",{size:7,fill:e.dim,anchor:"end",mono:!0}),i.appendChild(l("line",{x1:150,y1:60,x2:680,y2:60,stroke:e.line,"stroke-opacity":.7})),i.appendChild(l("line",{x1:150,y1:58,x2:150,y2:62,stroke:e.dim,"stroke-opacity":.6})),i.appendChild(l("line",{x1:680,y1:58,x2:680,y2:62,stroke:e.dim,"stroke-opacity":.6})),t(20,77,"CPU",{size:8.5,weight:700,fill:e.dim}),d(m(0),66,h(8.41),e.dim,"launch / setup",14,7),i.appendChild(l("rect",{x:m(8.52),y:83,width:h(18.6),height:6,rx:3,fill:e.panel2,stroke:e.line})),t(m(8.52)+4,98,"CPU waits on GPU",{size:7,fill:e.dim}),t(20,121,"GPU stream",{size:8.5,weight:700,fill:e.dim}),d(m(8.21),108,h(18.9),e.teal,"fused SDPA · 18.9 ms",20,7.5),t(m(8.21)+4,139,"one kernel",{size:6.5,fill:e.dim}),t(20,165,"HBM traffic",{size:8.5,weight:700,fill:e.dim}),d(m(8.21),149,h(18.9),e.accent,"read Q/K/V · 48 MiB",13,7.5),d(m(8.21),165,h(18.9),e.bad,"write O · 16 MiB",13,7.5),t(20,198,"compute active",{size:8.5,weight:700,fill:e.dim}),d(m(8.21),188,h(18.9),e.teal,"1 fused kernel",13,7.5),t(20,224,"HBM buffers",{size:8.5,weight:700,fill:e.dim});const p=(g,r,c,T,a,f=!1)=>{i.appendChild(l("rect",{x:g,y:232,width:r,height:26,rx:5,fill:f?"none":a,"fill-opacity":.16,stroke:a,"stroke-opacity":.7,"stroke-dasharray":f?"4 3":"0"})),t(g+6,249,c,{size:8.5,fill:f?e.dim:e.fg,mono:!0}),t(g+r-6,249,T,{size:6.5,fill:a,anchor:"end",mono:!0})};p(150,58,"Q","16 MiB",e.accent),p(214,58,"K","16 MiB",e.accent),p(278,58,"V","16 MiB",e.accent),p(342,118,"S / P","not materialized",e.bad,!0),p(466,58,"O","16 MiB",e.ok),i.appendChild(l("rect",{x:20,y:276,width:680,height:112,rx:9,fill:e.panel,"fill-opacity":.55,stroke:e.teal,"stroke-opacity":.5})),t(34,298,"what the fused kernel buys",{size:10.5,weight:700,fill:e.teal}),t(34,316,"naive: 55.4 ms GPU · 2.22 GB peak · ~6.1 GiB HBM traffic",{size:8.5,fill:e.dim}),t(34,334,"fused: 18.9 ms GPU · 64 MiB peak · ~64 MiB HBM traffic",{size:8.5,fill:e.fg}),t(34,352,"2.9× less GPU time · 34× lower peak · ~97× less traffic",{size:9,weight:700,fill:e.ok}),t(34,370,"PyTorch efficient attention on SM75 — not FlashAttention; true FA needs SM80+.",{size:8,fill:e.warn}),t(20,414,"The full N×N scores and probabilities never exist; the kernel keeps tiles on chip.",{size:8,fill:e.dim})}function ge(){U!==null&&(window.cancelAnimationFrame(U),U=null),j=!1}function _e(i){if(U=null,!j)return;const n=Math.min(.05,(i-oe)/1e3);oe=i,R=Math.min(1,R+n/se.seconds(se.stepSeconds)),R>=1&&(R=1,y>=3&&($[L]=!0),he?(he=!1,j=!1):y<3?(y+=1,R=0):($[L]=!0,L<3?(L+=1,y=1,R=0):j=!1)),Q(4),j&&(ce===null||fe.has(4))&&(U=window.requestAnimationFrame(_e))}function Ge(){if(j){ge(),Q(4);return}y>=3&&L>=3&&(L=0,$.fill(!1),y=0),y===0&&(y=1),R=0,he=!1,j=!0,oe=performance.now(),U=window.requestAnimationFrame(_e),Q(4)}function je(){ge(),y>=3?($[L]=!0,L<3?(L+=1,y=1):(L=0,$.fill(!1),y=1)):y===0?y=1:y+=1,R=0,he=!0,j=!0,oe=performance.now(),U=window.requestAnimationFrame(_e),Q(4)}function Re(i){const n=[[-.68,-1.14,.34],[.12,-.4,.8],[.2,-.1,.45],[-.3,.1,.05]],s=it.slice(0,3),u=L,m=n[u],h=B=>{let k=-1/0,S=0;const D=[0,0,0];for(let P=0;P<=B;P++){const F=Math.max(k,m[P]),X=k===-1/0?0:Math.exp(k-F),ne=Math.exp(m[P]-F);S=S*X+ne;for(let W=0;W<3;W++)D[W]=D[W]*X+ne*s[P][W];k=F}return{m:k,l:S,o:D}},d=h(1),p=h(2),g=Math.exp(m[2]-p.m),r=Math.min(1,Math.max(0,R)),c=se.ease(r),T=(B,k)=>se.segment(r,B,k),a=y===2?c:y>=3?1:0,f=y===2?c:y>=3?1:0,x=y>=3?T(.62,1):0,M=78+u*50,H=d.m+(p.m-d.m)*a,w=d.l+(p.l-d.l)*a,O=Math.min(...m),z=Math.max(...m),K=(B,k,S,D,P=1,F=40,X=20)=>{P<=.02||(i.appendChild(l("rect",{x:B-F/2,y:k-X/2,width:F,height:X,rx:5,fill:D,"fill-opacity":.1+.16*P,stroke:D,"stroke-opacity":.7*P})),t(B,k+3.5,S,{anchor:"middle",size:7.2,fill:D,mono:!0}))},_=B=>y===B;t(20,24,"one new K/V · online softmax in three steps",{size:10.5,weight:700,fill:e.fg}),t(20,42,"Q·K → s  ·  s + (m, ℓ) → p  ·  p, ℓ, V → O",{size:8,fill:e.dim});for(let B=0;B<4;B++){const k=B===u,S=$[B],D=k||S,P=78+B*50;i.appendChild(l("rect",{x:30,y:P,width:70,height:30,rx:6,fill:k?e.accent:e.panel2,"fill-opacity":k?.18:.5,stroke:k?e.accent:e.line,"stroke-width":k?1.6:1})),t(65,P+19,"Q"+B,{anchor:"middle",size:10,weight:700,fill:D?e.fg:e.dim,mono:!0});const F=S?1:k?x:0;i.appendChild(l("rect",{x:590,y:P,width:100,height:30,rx:6,fill:F>0?e.purple:e.panel2,"fill-opacity":F>0?.12+.22*F:.5,stroke:F>0?e.purple:e.line,"stroke-width":k?1.5:1})),t(640,P+19,S?"O ✓":"O",{anchor:"middle",size:10,weight:700,fill:F>0?e.fg:e.dim,mono:!0})}if(t(30,267,"Q loop",{size:7.5,fill:e.dim}),t(590,267,"one O per Q",{size:7.5,fill:e.dim}),i.appendChild(l("rect",{x:350,y:62,width:90,height:30,rx:6,fill:e.ok,"fill-opacity":y>=1?.22:.12,stroke:e.ok})),t(395,81,"K new",{anchor:"middle",size:10,weight:700,fill:e.fg,mono:!0}),i.appendChild(l("rect",{x:350,y:382,width:90,height:30,rx:6,fill:e.purple,"fill-opacity":.18,stroke:e.purple})),t(395,401,"V new",{anchor:"middle",size:10,weight:700,fill:e.fg,mono:!0}),y===1){const B=Math.max(0,1-(r-.7)/.2),k={x:65,y:M+15},S={x:k.x+(395-k.x)*c,y:k.y+(150-k.y)*c};K(S.x,S.y,"Q",e.accent,B,30,18);const D={x:395,y:85+60*c};if(K(D.x,D.y,"K",e.ok,B,30,18),r>.55){const P=Math.min(1,(r-.55)/.3);i.appendChild(l("circle",{cx:395,cy:150,r:7+18*P,fill:"none",stroke:e.warn,"stroke-opacity":.55*(1-P)}))}r>.45&&K(395,150,"s",e.warn,Math.min(1,(r-.45)/.3),40,20),r>.45&&t(430,146,"logit",{size:8,fill:e.warn})}i.appendChild(l("rect",{x:20,y:278,width:316,height:136,rx:8,fill:e.panel,"fill-opacity":.5,stroke:e.line})),t(34,295,"state for Q"+u,{size:8.5,weight:700,fill:e.dim});const E=a>.02;t(34,315,"m",{size:8.5,fill:e.accent,mono:!0}),t(48,315,"running max",{size:7.5,fill:e.dim}),t(274,315,d.m.toFixed(2),{anchor:"end",size:7.5,fill:e.dim,mono:!0}),t(282,315,"→",{anchor:"middle",size:7.5,fill:e.dim}),t(324,315,p.m.toFixed(2),{anchor:"end",size:8,fill:E?e.accent:e.dim,mono:!0}),i.appendChild(l("rect",{x:34,y:321,width:290,height:7,rx:3.5,fill:e.panel2,stroke:e.line}));const V=34+290*(z===O?1:(H-O)/(z-O));i.appendChild(l("circle",{cx:V,cy:324.5,r:4,fill:e.accent})),t(34,349,"ℓ",{size:8.5,fill:e.teal,mono:!0}),t(48,349,"running denominator",{size:7.5,fill:e.dim}),t(274,349,d.l.toFixed(2),{anchor:"end",size:7.5,fill:e.dim,mono:!0}),t(282,349,"→",{anchor:"middle",size:7.5,fill:e.dim}),t(324,349,p.l.toFixed(2),{anchor:"end",size:8,fill:E?e.teal:e.dim,mono:!0}),i.appendChild(l("rect",{x:34,y:355,width:290,height:7,rx:3.5,fill:e.panel2,stroke:e.line}));const de=Math.max(2,290*(w/Math.max(d.l,p.l))),J=34+de;if(i.appendChild(l("rect",{x:34,y:355,width:de,height:7,rx:3.5,fill:e.teal,"fill-opacity":.85})),t(34,383,"p",{size:8.5,fill:e.ok,mono:!0}),t(48,383,"new weight",{size:7.5,fill:e.dim}),t(324,383,f>.05?g.toFixed(2):"—",{anchor:"end",size:8,fill:e.ok,mono:!0}),i.appendChild(l("rect",{x:34,y:389,width:250,height:7,rx:3.5,fill:e.panel2,stroke:e.line})),i.appendChild(l("rect",{x:34,y:389,width:Math.max(2,250*g*f),height:7,rx:3.5,fill:e.ok,"fill-opacity":.85})),y===2){const B=395+-99*c,k=150+146*c;K(B,k,"s",e.warn,1-c,40);const S=T(.4,.95);S>0&&S<1&&(i.appendChild(l("circle",{cx:296+(V-296)*S,cy:296+(324.5-296)*S,r:3.5,fill:e.accent,"fill-opacity":.9})),i.appendChild(l("circle",{cx:296+(J-296)*S,cy:296+(358.5-296)*S,r:3.5,fill:e.teal,"fill-opacity":.9})));const D=1-Math.abs(.5-Math.min(1,r))*2;r<1&&(i.appendChild(l("circle",{cx:V,cy:324.5,r:3+4*D,fill:"none",stroke:e.accent,"stroke-opacity":.35+.3*D})),i.appendChild(l("circle",{cx:J,cy:358.5,r:3+4*D,fill:"none",stroke:e.teal,"stroke-opacity":.35+.3*D}))),r>.5&&K(310,393,"p",e.ok,Math.min(1,(r-.5)/.25),24,16)}if(y===3){const B={x:640,y:M+15},k={x:336,y:393},S={x:336,y:358},D={x:395,y:397},P=T(.02,.62),F=T(.1,.7),X=T(.38,.94),ne=(ie,we)=>{i.appendChild(l("line",{x1:ie.x,y1:ie.y,x2:B.x,y2:B.y,stroke:we,"stroke-opacity":.16,"stroke-dasharray":"3 4"}))};ne(k,e.ok),ne(S,e.teal),ne(D,e.purple);const W=(ie,we)=>({x:ie.x+(B.x-ie.x)*we,y:ie.y+(B.y-ie.y)*we}),Ce=W(k,P),Te=W(S,X),Ke=W(D,F);K(Ce.x,Ce.y,"p",e.ok,1-P*P*P,22,18),K(Te.x,Te.y,"ℓ",e.teal,1-X*X*X,22,18),K(Ke.x,Ke.y,"V",e.purple,1-F*F*F,22,18)}i.appendChild(l("rect",{x:20,y:430,width:330,height:166,rx:8,fill:e.panel,"fill-opacity":.5,stroke:e.line})),t(34,448,"what the letters mean",{size:8.5,weight:700,fill:e.dim}),t(34,470,"m · running max",{size:8.5,weight:700,fill:e.accent}),t(34,484,"the largest logit seen so far",{size:8,fill:e.dim}),t(34,496,"subtracting it keeps exp() finite",{size:8,fill:e.dim}),t(34,516,"ℓ · running denominator",{size:8.5,weight:700,fill:e.teal}),t(34,530,"sum of exp(s − m) over all K/V so far",{size:8,fill:e.dim}),t(34,542,"the divisor that normalizes O at the end",{size:8,fill:e.dim}),t(34,562,"p · new weight",{size:8.5,weight:700,fill:e.ok}),t(34,576,"exp(sₙ − mₙ) for the new K/V",{size:8,fill:e.dim}),t(34,588,"p/ℓ is its final softmax probability",{size:8,fill:e.dim}),i.appendChild(l("rect",{x:358,y:430,width:342,height:166,rx:8,fill:e.panel,"fill-opacity":.5,stroke:e.line})),t(370,448,"update formulas",{size:8.5,weight:700,fill:e.dim}),_(1)&&i.appendChild(l("rect",{x:362,y:456,width:334,height:22,rx:5,fill:e.accent,"fill-opacity":.08})),t(370,472,"1",{size:8,fill:_(1)?e.accent:e.dim,mono:!0}),t(386,472,"sₙ = q · kₙ / √d",{size:9,fill:_(1)?e.fg:e.dim,mono:!0}),_(2)&&i.appendChild(l("rect",{x:362,y:482,width:334,height:54,rx:5,fill:e.accent,"fill-opacity":.08})),t(370,498,"2",{size:8,fill:_(2)?e.accent:e.dim,mono:!0}),t(386,498,"mₙ = max(mₒ, sₙ)",{size:9,fill:_(2)?e.fg:e.dim,mono:!0}),t(386,514,"p = exp(sₙ − mₙ)",{size:9,fill:_(2)?e.fg:e.dim,mono:!0}),t(386,530,"ℓₙ = exp(mₒ − mₙ) · ℓₒ + p",{size:9,fill:_(2)?e.fg:e.dim,mono:!0}),_(3)&&i.appendChild(l("rect",{x:362,y:540,width:334,height:26,rx:5,fill:e.accent,"fill-opacity":.08})),t(370,558,"3",{size:8,fill:_(3)?e.accent:e.dim,mono:!0}),t(386,558,"Oₙ = (ℓₒ · exp(mₒ − mₙ) · Oₒ + p · Vₙ) / ℓₙ",{size:8.4,fill:_(3)?e.fg:e.dim,mono:!0}),t(370,578,"p is unnormalized; the division by ℓ is the last operation.",{size:7.5,fill:e.dim});const We=["Press Step or Run. m, ℓ and O carry over from one key/value tile to the next.","1 · Form the new logit: sₙ = q · kₙ / √d.","2 · Update m and ℓ, then form p = exp(sₙ − mₙ).","3 · p·V accumulates into O; ℓ is the divisor that normalizes it."][y];t(20,650,We,{size:9.5,fill:e.fg}),G(i,20,606,82,"▶ Step",()=>{je()}),G(i,110,606,100,j?"⏸ Pause":"▶ Run",()=>{Ge()}),G(i,218,606,82,"↺ Reset",()=>{ge(),L=0,$.fill(!1),y=0,R=0,Q(4)}),t(318,622,"Q "+(u+1)+" / 4 · step "+y+" / 3",{size:9.2,fill:e.dim,mono:!0})}function Xe(i){i.appendChild(ve("arw-k",e.dim));const n=[{v:"v1",year:"2022",hw:"A100 · SM80",note:"IO-aware tiling"},{v:"v2",year:"2023",hw:"A100 / H100",note:"work partitioning"},{v:"v3",year:"2024",hw:"H100 · SM90",note:"TMA · WGMMA · FP8"},{v:"v4",year:"2025",hw:"B200 · SM100",note:"tcgen05 · TMEM"}],s=[e.dim,e.teal,e.accent,e.ok],u=150,m=24,h=20,d=34;n.forEach((p,g)=>{const r=h+g*(u+m);i.appendChild(l("rect",{x:r,y:d,width:u,height:84,rx:8,fill:e.panel,"fill-opacity":.6,stroke:s[g],"stroke-opacity":.8})),t(r+12,d+24,p.v,{size:14,weight:700,fill:s[g],mono:!0}),t(r+44,d+23,p.year,{size:8.5,fill:e.dim,mono:!0}),t(r+12,d+47,p.hw,{size:8,fill:e.fg,mono:!0}),t(r+12,d+65,p.note,{size:8,fill:e.dim}),g<n.length-1&&I(i,r+u+3,d+42,r+u+m-3,d+42,e.dim,"arw-k")}),t(20,142,"same math · one forward pass · the schedule moves between units",{size:8.5,fill:e.dim})}return Oe(),{destroy(){ce?.disconnect(),te(),ue(),ge()}}};export{st as default};
