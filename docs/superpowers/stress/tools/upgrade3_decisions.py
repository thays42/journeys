
for k, key in [('uc-pkg-01', 'screen:Source:chunk-output'), ('uc-run-01', 'screen:Source:chunk-output'), ('uc-run-01', 'screen:Plots:history')]:
    U[k]['decisions'].pop(key, None)
