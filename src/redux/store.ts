    import { configureStore } from '@reduxjs/toolkit'
    import  inspectReducer from './inspectReducer'
    export const store = configureStore({
        reducer:{
        inspect:inspectReducer
        }
    })

    export type RootState = ReturnType<typeof store.getState>
    export type AppDispatch = typeof store.dispatch
    export type AppStore = typeof store