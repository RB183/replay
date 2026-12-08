export interface SpanRecord {
  id: string;
  traceId: string;
  parentSpanId: string | null;
  service: string;
  operation: string;
  startTime: bigint;
  durationMs: number;
  status: number;
  error: string | null;
}

export interface WaterfallSpan {
  spanId: string;
  parentSpanId: string | null;
  service: string;
  operation: string;
  startOffsetMs: number;
  durationMs: number;
  status: number;
  error: string | null;
}

export interface SpanNode extends WaterfallSpan {
  children: SpanNode[];
}

export interface SpanTreeResult {
  roots: SpanNode[];
  orderedSpans: WaterfallSpan[];
}

/**
 * Reconstructs parent-child span hierarchy in O(N) time using Map<spanId, SpanNode>
 * and computes startOffsetMs relative to the root trace start timestamp.
 */
export function buildSpanTree(
  spans: SpanRecord[],
  traceStartedAt: bigint
): SpanTreeResult {
  if (spans.length === 0) {
    return { roots: [], orderedSpans: [] };
  }

  const nodeMap = new Map<string, SpanNode>();

  // Pass 1: Materialize all SpanNodes and compute clamped startOffsetMs in O(N).
  for (const span of spans) {
    const startOffsetMs = Math.max(0, Number(span.startTime - traceStartedAt));
    nodeMap.set(span.id, {
      spanId: span.id,
      parentSpanId: span.parentSpanId,
      service: span.service,
      operation: span.operation,
      startOffsetMs,
      durationMs: span.durationMs,
      status: span.status,
      error: span.error,
      children: [],
    });
  }

  const roots: SpanNode[] = [];

  // Pass 2: Link parent -> child relationships in O(N).
  for (const span of spans) {
    const node = nodeMap.get(span.id)!;
    const parentId = span.parentSpanId;

    if (parentId && parentId !== span.id) {
      const parent = nodeMap.get(parentId);
      if (parent) {
        parent.children.push(node);
        continue;
      }
    }

    roots.push(node);
  }

  // Pass 3: Iterative DFS pre-order traversal in O(N) with cycle protection.
  const orderedSpans: WaterfallSpan[] = [];
  const visited = new Set<string>();

  const traverse = (startNodes: SpanNode[]): void => {
    const stack: SpanNode[] = [];
    for (let i = startNodes.length - 1; i >= 0; i--) {
      stack.push(startNodes[i]);
    }

    while (stack.length > 0) {
      const current = stack.pop()!;
      if (visited.has(current.spanId)) {
        continue;
      }
      visited.add(current.spanId);

      orderedSpans.push({
        spanId: current.spanId,
        parentSpanId: current.parentSpanId,
        service: current.service,
        operation: current.operation,
        startOffsetMs: current.startOffsetMs,
        durationMs: current.durationMs,
        status: current.status,
        error: current.error,
      });

      for (let i = current.children.length - 1; i >= 0; i--) {
        const child = current.children[i];
        if (!visited.has(child.spanId)) {
          stack.push(child);
        }
      }
    }
  };

  traverse(roots);

  // Handle any disconnected cyclic components if malformed spans formed an isolated cycle.
  if (visited.size < nodeMap.size) {
    const remaining: SpanNode[] = [];
    for (const node of nodeMap.values()) {
      if (!visited.has(node.spanId)) {
        remaining.push(node);
      }
    }
    traverse(remaining);
  }

  return { roots, orderedSpans };
}
