"use client";

import PersonLinkView, { type PersonLinkData } from "@/ui/people/personLink/PersonLink";
import { useDrawerStore } from "@/store/drawerStore";

type PersonLinkProps = { person: PersonLinkData; variant?: "row" | "node" | "inline"; size?: number };

export default function PersonLink({ person, variant = "row", size }: PersonLinkProps) {
  const openPerson = useDrawerStore((s) => s.openPerson);
  return <PersonLinkView person={person} variant={variant} size={size} onOpen={() => openPerson(person.id)} />;
}
