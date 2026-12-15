import type { Era, EraEvent, MapLabel } from "@srb/contracts";
import type { FieldErrors } from "@/types/form";
import type { FormMode, ReferenceOptions } from "@/types/resource";
import Repeater from "@/components/repeater/Repeater";
import RingField from "@/components/ringField/RingField";
import { NumberField, SelectField, TextArea, TextField } from "@/ui/form/Field";
import { IdField, Section } from "@/ui/resources/resource/fields/Section";
import { SerbianSection, SrArea, SrMatched, SrText, srName } from "@/ui/resources/resource/fields/Serbian";

type EraFieldsProps = { entity: Era | null; options: ReferenceOptions; errors: FieldErrors; mode: FormMode };

export default function EraFields({ entity, options, errors, mode }: EraFieldsProps) {
  const sr = entity?.translations?.sr;

  return (
    <>
      <Section title="Basics">
        <IdField mode={mode} id={entity?.id} error={errors.id} example="raska" />
        <NumberField name="sort" label="Sort" step="integer" defaultValue={entity?.sort} error={errors.sort} hint="Order on the timeline" />
        <TextField name="short" label="Short name" defaultValue={entity?.short} error={errors.short} />
        <TextField name="name" label="Full name" defaultValue={entity?.name} error={errors.name} wide />
        <TextField name="yearsLabel" label="Years label" defaultValue={entity?.yearsLabel} error={errors.yearsLabel} hint="As displayed, e.g. 1166–1217" />
        <NumberField name="startYear" label="Start year" step="integer" defaultValue={entity?.startYear} error={errors.startYear} />
        <NumberField name="endYear" label="End year" step="integer" defaultValue={entity?.endYear} error={errors.endYear} />
        <SelectField name="capital" label="Capital" options={options.cities} emptyLabel="No capital" defaultValue={entity?.capital} error={errors.capital} optional />
      </Section>

      <Section title="Text">
        <TextField name="peopleLabel" label="People heading" defaultValue={entity?.peopleLabel} error={errors.peopleLabel} hint="e.g. Rulers & key figures" />
        <TextArea name="summary" label="Summary" defaultValue={entity?.summary} error={errors.summary} rows={5} />
      </Section>

      <Section title="Map">
        <RingField
          name="border"
          label="Border ring"
          clearLabel="No Serbian state in this era (clear border)"
          initial={entity?.border ?? null}
          error={errors.border}
          hint="At least 3 points. Paste GeoJSON-style coordinates: [[lon, lat], …]."
        />
        <RingField name="kosovo" label="Kosovo ring" clearLabel="No separate Kosovo outline (clear)" initial={entity?.kosovo ?? null} error={errors.kosovo} />
        <Repeater<MapLabel>
          name="neighbors"
          legend="Neighbour labels"
          itemLabel="neighbour"
          items={entity?.neighbors ?? []}
          error={errors.neighbors}
          renderRow={(item, row) => (
            <>
              <TextField name={`${row}.label`} label="Label" defaultValue={item?.label} error={errors[`${row}.label`]} />
              <NumberField name={`${row}.lon`} label="Longitude" step="decimal" defaultValue={item?.lon} error={errors[`${row}.lon`]} />
              <NumberField name={`${row}.lat`} label="Latitude" step="decimal" defaultValue={item?.lat} error={errors[`${row}.lat`]} />
            </>
          )}
        />
      </Section>

      <Section title="Events">
        <Repeater<EraEvent>
          name="events"
          legend="Timeline events"
          itemLabel="event"
          items={entity?.events ?? []}
          error={errors.events}
          renderRow={(item, row) => (
            <>
              <TextField name={`${row}.year`} label="Year" defaultValue={item?.year} error={errors[`${row}.year`]} hint="Text, e.g. 1389 or c. 1200" />
              <TextField name={`${row}.text`} label="Event" defaultValue={item?.text} error={errors[`${row}.text`]} wide />
            </>
          )}
        />
      </Section>

      <SerbianSection>
        <SrText field="short" label="Short name" value={sr?.short} errors={errors} />
        <SrText field="name" label="Full name" value={sr?.name} errors={errors} wide />
        <SrText field="yearsLabel" label="Years label" value={sr?.yearsLabel} errors={errors} />
        <SrText field="peopleLabel" label="People heading" value={sr?.peopleLabel} errors={errors} />
        <SrArea field="summary" label="Summary" value={sr?.summary} errors={errors} rows={5} />
        <SrMatched field="neighbors" legend="Neighbour labels" english={(entity?.neighbors ?? []).map((neighbor) => neighbor.label)} values={sr?.neighbors} errors={errors} />
        <Repeater<EraEvent>
          name={srName("events")}
          legend="Timeline events"
          itemLabel="event"
          hint="Each event pairs with the next English event of the same year, in order. An English event without a Serbian pair is shown in English."
          items={sr?.events ?? []}
          error={errors[srName("events")]}
          renderRow={(item, row) => (
            <>
              <TextField name={`${row}.year`} label="Year" defaultValue={item?.year} error={errors[`${row}.year`]} lang="sr-Cyrl" />
              <TextField name={`${row}.text`} label="Event" defaultValue={item?.text} error={errors[`${row}.text`]} lang="sr-Cyrl" wide />
            </>
          )}
        />
      </SerbianSection>
    </>
  );
}
