import type { DynastyTree, Generation } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode, Option, ReferenceOptions } from "@/types/resource";
import Repeater from "@/components/repeater/Repeater";
import { NumberField, SelectField, TextArea, TextField } from "@/ui/form/Field";
import { IdField, Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrArea, SrMatched, SrText } from "@/ui/resources/resource/fields/Serbian";

type DynastyFieldsProps = { entity: DynastyTree | null; options: ReferenceOptions; errors: FieldErrors; mode: FormMode };

type Group = Generation[number];

const EMPTY_GROUP: Group = { from: "", people: [""] };

function GroupRows({ name, groups, people, errors }: { name: string; groups: Generation; people: Option[]; errors: FieldErrors }) {
  return (
    <Repeater<Group>
      nested
      name={name}
      legend="Groups"
      itemLabel="group"
      hint="Each group lists siblings descended from the same parent(s)."
      items={groups}
      error={errors[name]}
      renderRow={(group, row) => (
        <>
          <TextField name={`${row}.from`} label="Descended from" defaultValue={group?.from} error={errors[`${row}.from`]} hint="e.g. Nemanja & Ana" wide />
          <Repeater<string>
            nested
            name={`${row}.people`}
            legend="People"
            itemLabel="person"
            items={group?.people ?? [""]}
            error={errors[`${row}.people`]}
            renderRow={(person, personRow) => <SelectField name={personRow} label="Person" options={people} defaultValue={person} error={errors[personRow]} wide />}
          />
        </>
      )}
    />
  );
}

export default function DynastyFields({ entity, options, errors, mode }: DynastyFieldsProps) {
  const sr = entity?.translations?.sr;

  return (
    <>
      <Section title="Basics">
        <IdField mode={mode} id={entity?.id} error={errors.id} example="nemanjic" />
        <NumberField name="sort" label="Sort" step="integer" defaultValue={entity?.sort} error={errors.sort} />
        <TextField name="label" label="Short label" defaultValue={entity?.label} error={errors.label} hint="e.g. Nemanjić" />
        <TextField name="name" label="Name" defaultValue={entity?.name} error={errors.name} hint="e.g. House of Nemanjić" />
        <TextField name="span" label="Span" defaultValue={entity?.span} error={errors.span} hint="e.g. 1166–1371" />
        <TextArea name="note" label="Note" defaultValue={entity?.note} error={errors.note} rows={4} />
      </Section>

      <Section title="Family tree">
        <Repeater<Generation>
          name="generations"
          legend="Generations"
          itemLabel="generation"
          hint="Oldest generation first."
          items={entity?.generations ?? []}
          error={errors.generations}
          renderRow={(generation, row) => <GroupRows name={row} groups={generation ?? [EMPTY_GROUP]} people={options.people} errors={errors} />}
        />
      </Section>

      <SerbianSection>
        <SrText field="label" label="Short label" value={sr?.label} errors={errors} />
        <SrText field="name" label="Name" value={sr?.name} errors={errors} />
        <SrText field="span" label="Span" value={sr?.span} errors={errors} />
        <SrArea field="note" label="Note" value={sr?.note} errors={errors} rows={4} />
        {(entity?.generations ?? []).map((generation, index) => (
          <SrMatched
            key={index}
            field={`generations.${index}`}
            legend={`Generation ${index + 1}: descended from`}
            english={generation.map((group) => group.from)}
            values={sr?.generations?.[index]}
            errors={errors}
          />
        ))}
      </SerbianSection>
    </>
  );
}
