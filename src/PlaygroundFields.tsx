import {useId} from 'react';
import {Field,FieldLabel} from './components/field';
import {Input,type InputProps} from './components/input';
import {Slider} from './components/slider';

type ColorSettingProps=Omit<InputProps,'label'|'id'|'value'|'type'> & {
 label:string;
 value:string;
};

export function ColorSetting({label,value,...props}:ColorSettingProps){
 const id=useId();
 return (
  <Field className="playground-setting">
   <div className="playground-setting-label">
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <output htmlFor={id}>{value}</output>
   </div>
   <Input id={id} type="color" value={value} {...props}/>
  </Field>
 );
}

interface RangeSettingProps {
 label:string;
 'aria-label'?:string;
 value:number;
 display?:string;
 min:number|string;
 max:number|string;
 step?:number|string;
 onValueChange:(value:number)=>void;
}

export function RangeSetting({
 label,'aria-label':name,value,display=String(value),min,max,step=1,onValueChange,
}:RangeSettingProps){
 return (
  <Field className="playground-setting">
   <div className="playground-setting-label">
    <span className="av-label">{label}</span>
    <output>{display}</output>
   </div>
   <Slider aria-label={name??label} value={[value]} min={Number(min)} max={Number(max)}
    step={Number(step)} onValueChange={([next])=>onValueChange(next)}/>
  </Field>
 );
}
