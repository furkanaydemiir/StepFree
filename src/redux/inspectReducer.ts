import { createSlice } from "@reduxjs/toolkit";

export interface inspectState{
    isInspect:boolean
}

const initialState : inspectState = {
    isInspect: true
}

export const inspectSlice = createSlice({
    name:'isInspect',
    initialState,
    reducers:{
        adjustSelectRoute: (state)=>{
            state.isInspect = false
        },
        adjustInspect:(state)=>{
            state.isInspect = true
        }
    }
})
export const { adjustInspect,adjustSelectRoute } = inspectSlice.actions
export default inspectSlice.reducer

