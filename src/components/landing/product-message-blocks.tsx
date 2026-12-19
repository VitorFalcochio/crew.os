"use client";

import { MessageBlocks } from "@/components/conversation/message-blocks";
import type { MessageBlock } from "@/features/conversation/blocks";

/** Renderizador real do produto em uma fronteira cliente, com ações desabilitadas na demonstração. */
export function ProductMessageBlocks({ blocks }: { blocks: MessageBlock[] }) {
  return <MessageBlocks blocks={blocks} />;
}
