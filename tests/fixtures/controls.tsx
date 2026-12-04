import {createRoot,type Root} from 'react-dom/client';
import {useState} from 'react';
import {FrostProvider,FrostScene} from '../../src/components/frost';
import {Button} from '../../src/components/button';
import {Checkbox} from '../../src/components/checkbox';
import {Input} from '../../src/components/input';
import {InputGroupButton} from '../../src/components/input-group';
import {DataTable} from '../../src/components/data-table';
import {Carousel,CarouselContent,CarouselItem,CarouselNext,CarouselPrevious} from '../../src/components/carousel';
import '../../src/components/styles.css';
import '../../src/components/material.css';
import '../../src/components/collection.css';
import '../../src/components/layout.css';
function Controls(){const[submits,setSubmits]=useState(0),[clicks,setClicks]=useState(0);return <FrostProvider><form onSubmit={event=>{event.preventDefault();setSubmits(v=>v+1)}} style={{padding:24,maxWidth:500}}><Checkbox label="Mixed checkbox" defaultChecked="indeterminate"/><Checkbox label="Disabled checkbox" checked disabled/><Button>Keyboard pressure</Button><Button asChild disabled><a href="#forbidden" onClick={()=>setClicks(v=>v+1)}>Disabled link</a></Button><InputGroupButton>Auxiliary action</InputGroupButton><DataTable pageSize={0} columns={[{accessorKey:'name',header:'Name'}]} data={[{name:'Alpha'},{name:'Beta'}]}/><Carousel><CarouselContent><CarouselItem><Input label="Carousel text" defaultValue="A steady caret"/></CarouselItem><CarouselItem>Second slide</CarouselItem></CarouselContent><CarouselPrevious/><CarouselNext/></Carousel><FrostScene kind="light" style={{padding:20}}><Checkbox label="Optical checkbox" defaultChecked/><Button>Primary optical action</Button></FrostScene><output aria-label="Form submissions">{submits}</output><output aria-label="Disabled activations">{clicks}</output></form></FrostProvider>}
const state=window as unknown as {frostRegressionRoot?:Root};state.frostRegressionRoot?.unmount();document.getElementById('control-regression-fixture')?.remove();const fixture=document.createElement('div');fixture.id='control-regression-fixture';document.body.append(fixture);state.frostRegressionRoot=createRoot(fixture);state.frostRegressionRoot.render(<Controls/>);
