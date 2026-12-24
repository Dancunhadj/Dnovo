module.exports=["[project]/instrumentation.ts [instrumentation] (ecmascript)",((__turbopack_context__) => {
"use strict";

/** Ao iniciar o servidor de produção: emite sozinho, a cada 5 minutos, as etiquetas pagas que esperavam saldo no SuperFrete. */ __turbopack_context__.s([
    "register",
    ()=>register
]);
async function register() {
    if ("TURBOPACK compile-time truthy", 1) {
        const remoteDatabase = process.env.DATABASE_URL || process.env.MYSQL_HOST || process.env.MYSQL_URL;
        if ("TURBOPACK compile-time truthy", 1) return;
        //TURBOPACK unreachable
        ;
        const issueWaitingLabels = undefined;
        const run = undefined;
    }
}
})];

//# sourceMappingURL=instrumentation_ts_1oq3o45biku4v._.js.map