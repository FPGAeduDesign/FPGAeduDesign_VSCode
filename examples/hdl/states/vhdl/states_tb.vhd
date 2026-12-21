library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

entity states_tb is
end entity;

architecture sim of states_tb is
    signal clk        : std_logic := '0';
    signal reset      : std_logic := '1';
    signal led        : std_logic;
    signal state_view : std_logic_vector(1 downto 0);
begin
    dut : entity work.states_demo
        port map (clk => clk, reset => reset, led => led, state_view => state_view);
    clk <= not clk after 10 ns;
    reset <= '0' after 35 ns;

    process
        variable expected : natural := 0;
    begin
        for edge in 1 to 10 loop
            wait until rising_edge(clk);
            wait for 1 ns;
            if reset = '1' then
                expected := 0;
            else
                expected := (expected + 1) mod 3;
            end if;
            assert to_integer(unsigned(state_view)) = expected
                report "Estado incorrecto" severity failure;
            if expected = 1 then
                assert led = '1' report "LED incorrecto" severity failure;
            else
                assert led = '0' report "LED incorrecto" severity failure;
            end if;
        end loop;
        report "PASS: uno, dos, tres; 10 flancos verificados";
        std.env.stop;
        wait;
    end process;
end architecture;
